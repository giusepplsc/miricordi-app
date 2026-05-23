# Engagement engine — nudge push intelligenti

Estende il sistema push esistente (oggi: onboarding 4-step + reminder programmati) con una **seconda sequenza intelligente**, separata e a bassa frequenza, governata da un cooldown globale e da regole di stop. Tono: soft, premium, mai marketing.

## Architettura

Un **unico endpoint cron** `/api/public/push/engagement` (parallelo a `/onboarding`) chiamato da pg_cron una volta al giorno. Per ogni device sceglie **al massimo 1 nudge** secondo regole prioritizzate. Niente loop su più nudge per device, niente notifiche back-to-back.

```text
pg_cron (1x/giorno) → /api/public/push/engagement
                          ├─ per device:
                          │   1. filtri stop globali
                          │   2. scegli 1 nudge (priorità)
                          │   3. send + log
                          └─ rispetta cooldown 7g globale
```

## Tabella nuova: `engagement_log`

```sql
create table public.engagement_log (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  nudge_id text not null,        -- es. "zero:day1", "one:bollo", "dormant:return"
  status text not null,          -- 'sent' | 'dismissed' | 'opened' | 'failed'
  sent_at timestamptz not null default now()
);
create index on public.engagement_log (device_id, sent_at desc);
```

RLS: `deny all` su anon/authenticated (come le altre log). Lettura solo via `supabaseAdmin` dal cron.

`status='opened'` arriva via fetch dal Service Worker quando l'utente tappa la notifica (con `nudge_id` nel `data` del payload). `status='dismissed'` quando il SW intercetta `notificationclose`.

## Regole di scelta nudge (priorità, una sola per run)

Per ogni device, in ordine, primo che passa vince:

| # | Nudge id | Trigger | Testo (set rotabile, 2-3 varianti) | Icona |
|---|---|---|---|---|
| 1 | `zero:day1` | 0 reminder cloud, installato da ≥24h, mai inviato | "Vuoi salvare qualcosa che non vuoi dimenticare?" / "Carta d'identità, bollo, compleanni… ci pensiamo noi." | 🪪 |
| 2 | `zero:day4` | 0 reminder, installato da ≥4g, `zero:day1` già inviato | "Una scadenza, un compleanno, un documento. Bastano pochi secondi." | ✨ |
| 3 | `one:complete` | esattamente 1 reminder, creato da ≥3g | "Vuoi aggiungere anche le altre cose importanti?" | ⏰ |
| 4 | `one:auto` | 1 reminder ma nessuno categoria `auto`, installato ≥3g | "Bollo, assicurazione, revisione: te li ricordiamo noi." | 🚗 |
| 5 | `one:docs` | 1 reminder ma 0 categoria `documenti`, installato ≥5g | "Carta d'identità, passaporto, patente — non lasciarli scadere." | 🪪 |
| 6 | `dormant:return` | ≥3 reminder totali, ultima notifica/interazione ≥7g, ha reminder futuri o archivio | "Le tue cose importanti sono qui quando ti servono." | 📎 |
| 7 | `dormant:upcoming` | ≥1 reminder nei prossimi 7g, dormant ≥3g | "Hai promemoria in arrivo nei prossimi giorni." | ⏰ |

**Tono coerente** col set in `mem://features/notification-phrases`: mai imperativo aggressivo, mai "torna nell'app", mai esclamativi tipo "!!". Ogni nudge ha 2-3 varianti tra cui scegliere casualmente per evitare ripetitività percepita.

## Stop & cooldown (globali)

Prima di scegliere qualsiasi nudge, scarta il device se:

1. **Cooldown globale 7 giorni**: ultima entry `engagement_log.sent_at` < 7g fa → skip.
2. **Sequenza onboarding ancora attiva**: `onboarding_push_log` esiste ma `step < 4` → skip (priorità all'onboarding push esistente).
3. **Dismiss-stop**: 2 `status='dismissed'` consecutivi (ultimi 2 invii) → stop permanente engagement (ma onboarding resta).
4. **Opt-out**: niente subscription valida in `push_subscriptions`.
5. **Notifica reminder ravvicinata**: `notification_log` con `reminder_id NOT LIKE 'onboarding-%' AND reminder_id NOT LIKE 'engagement-%'` nelle ultime 24h → skip (utente ha appena ricevuto una notifica reale).
6. Per ogni `nudge_id`: max 1 invio nella vita del device (no ripetizioni dello stesso nudge).

## Icone

Le icone tematiche vivono nel **payload del push** come campo `icon` (URL a uno dei file PNG già nel `public/`) + emoji nel `body`. Il Service Worker già usa `icon` dal payload. Aggiungo asset minimali — riuso il logo esistente come fallback, le emoji nel corpo sono la differenziazione visiva primaria (coerente con set frasi attuale).

Non aggiungo PNG custom per ogni categoria: l'emoji a inizio body è sufficiente, discreta, coerente con il tono attuale e con `notification-phrases`. Se in futuro vorrai badge PNG dedicati li mettiamo in `public/notifications/`.

## Tracking dismiss/open

Aggiorno `public/sw.js` (o `service-worker.js`) per:
- su `notificationclick` con `data.nudgeId` → `fetch('/api/public/push/engagement/track', { method: 'POST', body: { nudgeId, deviceId, action: 'opened' } })`
- su `notificationclose` con `data.nudgeId` → idem con `action: 'dismissed'`

Nuovo endpoint `/api/public/push/engagement/track` (POST) che inserisce in `engagement_log` con lo status corrispondente. Auth: nessuna (è un beacon), valido solo se `nudge_id` esiste già in log con status `sent` per quel device nelle ultime 48h.

## Cron

Una pg_cron entry, una volta al giorno alle 10:30 locale (orario gentile):

```sql
select cron.schedule(
  'engagement-engine-daily',
  '30 9 * * *',  -- 10:30 Europe/Rome ≈ 09:30 UTC
  $$ select net.http_post(
    url:='https://miricordi.com/api/public/push/engagement',
    headers:='{"Content-Type":"application/json","apikey":"<anon>"}'::jsonb,
    body:='{}'::jsonb
  ) $$
);
```

## File toccati

**Nuovi:**
- `src/routes/api/public/push/engagement.ts` — endpoint cron principale (logica trigger, send, log)
- `src/routes/api/public/push/engagement.track.ts` — endpoint beacon dismiss/open
- migration: `engagement_log` table + RLS
- cron schedule (via tool `supabase--insert`, non migration)

**Modificati:**
- `public/sw.js` — handler `notificationclick`/`notificationclose` per beacon tracking quando payload ha `data.nudgeId`
- `src/lib/push.functions.ts` — n/a (probabilmente non serve, l'endpoint legge da admin)

## Cosa NON faccio

- Niente UI in-app per gestire questi nudge (sono server-only)
- Niente notifiche per utenti attivi (≥2 reminder e non dormant): regole sopra escludono già
- Niente A/B testing framework: rotazione testi semplice random tra 2-3 varianti
- Niente rate-limiting infrastrutturale Cloudflare: il cooldown 7g + max 1 nudge/run basta
- Niente PNG icone categoria custom in questa iterazione (emoji nel body)

## Verifica

1. Migration approvata → `engagement_log` esiste con RLS deny-all
2. `curl` POST manuale all'endpoint con anon key → 200 + `{ ok, processed, sent }`
3. Log: device con 0 reminder e installato ieri → riceve `zero:day1` con icona 🪪
4. Re-run subito dopo → 0 sent (cooldown 7g)
5. Cron schedulato e visibile in `cron.job`

## Tono — promemoria

Tutti i testi seguono `mem://features/notification-phrases`: gentile, discreto, mai "torna nell'app", mai marketing. Le icone emoji a inizio body restano discrete (🪪 🚗 🎂 💊 📎 ⏰ ✨), mai cuori, mai esclamazioni multiple. Coerente con tono Core del progetto.
