// Engagement engine — sequenza di nudge push intelligenti, separata
// dall'onboarding 4-step. Una volta al giorno, per ogni device, sceglie al
// massimo 1 nudge tra quelli applicabili rispettando:
//
//   - cooldown globale di 7 giorni per device
//   - priorità all'onboarding ancora attivo (step < 4)
//   - stop permanente se gli ultimi 2 invii sono stati dismissed
//   - silenzio nelle 24h successive a una notifica reminder reale
//   - ogni nudge_id può essere inviato al massimo 1 volta nella vita del device
//
// Tono: gentile, premium, mai marketing. Vedi mem://features/notification-phrases.

import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  buildPushPayload,
  type PushSubscription as WPSubscription,
} from "@block65/webcrypto-web-push";
import { loadVapid } from "@/lib/vapid.server";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const COOLDOWN_MS = 7 * DAY;

type NudgeId =
  | "zero:day1"
  | "zero:day4"
  | "one:complete"
  | "one:auto"
  | "one:docs"
  | "dormant:return"
  | "dormant:upcoming";

type NudgeText = { title: string; body: string };

// Set frasi rotabili (1-2 varianti per nudge). Niente "!!", niente "torna nell'app".
const NUDGE_TEXTS: Record<NudgeId, NudgeText[]> = {
  "zero:day1": [
    { title: "Qualcosa da non dimenticare?", body: "🪪 Carta d'identità, bollo, compleanni… ci pensiamo noi." },
    { title: "Pronti quando vuoi ✨", body: "Salva la prima cosa importante in pochi secondi." },
  ],
  "zero:day4": [
    { title: "Una scadenza, un appunto", body: "✨ Bastano pochi secondi per non dimenticarla più." },
  ],
  "one:complete": [
    { title: "Anche le altre cose importanti", body: "⏰ Aggiungile una alla volta, con calma." },
  ],
  "one:auto": [
    { title: "Bollo, assicurazione, revisione", body: "🚗 Te li ricordiamo noi al momento giusto." },
  ],
  "one:docs": [
    { title: "I tuoi documenti", body: "🪪 Carta d'identità, passaporto, patente — non lasciarli scadere." },
  ],
  "dormant:return": [
    { title: "Siamo qui ✨", body: "📎 Le tue cose importanti sono al sicuro, quando ti servono." },
  ],
  "dormant:upcoming": [
    { title: "In arrivo nei prossimi giorni", body: "⏰ Hai qualche promemoria che si avvicina." },
  ],
};

const NUDGE_PRIORITY: NudgeId[] = [
  "zero:day1",
  "zero:day4",
  "one:complete",
  "one:auto",
  "one:docs",
  "dormant:return",
  "dormant:upcoming",
];

type DeviceCtx = {
  deviceId: string;
  installedAt: number;
  remindersCount: number;
  /** ISO date "YYYY-MM-DD" per i futuri (entro 7g) */
  hasUpcomingNext7d: boolean;
  hasAuto: boolean;
  hasDocs: boolean;
  oldestReminderCreatedAt: number | null;
  lastEngagementSentAt: number | null;
  lastTwoEngagementStatuses: string[]; // ultimi 2 sample (più recenti prima)
  sentNudgeIds: Set<NudgeId>;
  onboardingActive: boolean; // ha onboarding log ma non step 4
  realNotificationLast24h: boolean;
};

function pickNudge(ctx: DeviceCtx, now: number): NudgeId | null {
  const ageMs = now - ctx.installedAt;
  const oldestReminderAge = ctx.oldestReminderCreatedAt ? now - ctx.oldestReminderCreatedAt : 0;

  for (const id of NUDGE_PRIORITY) {
    if (ctx.sentNudgeIds.has(id)) continue;
    switch (id) {
      case "zero:day1":
        if (ctx.remindersCount === 0 && ageMs >= DAY) return id;
        break;
      case "zero:day4":
        if (ctx.remindersCount === 0 && ageMs >= 4 * DAY && ctx.sentNudgeIds.has("zero:day1")) return id;
        break;
      case "one:complete":
        if (ctx.remindersCount === 1 && oldestReminderAge >= 3 * DAY) return id;
        break;
      case "one:auto":
        if (ctx.remindersCount >= 1 && !ctx.hasAuto && ageMs >= 3 * DAY) return id;
        break;
      case "one:docs":
        if (ctx.remindersCount >= 1 && !ctx.hasDocs && ageMs >= 5 * DAY) return id;
        break;
      case "dormant:return":
        // ≥3 reminder totali, ultima engagement ≥7g (già garantito dal cooldown), niente reminder ricevuto nelle 24h
        if (ctx.remindersCount >= 3 && (ctx.hasUpcomingNext7d || ctx.remindersCount > 0)) return id;
        break;
      case "dormant:upcoming":
        if (ctx.remindersCount >= 1 && ctx.hasUpcomingNext7d) return id;
        break;
    }
  }
  return null;
}

function randomText(id: NudgeId): NudgeText {
  const set = NUDGE_TEXTS[id];
  return set[Math.floor(Math.random() * set.length)];
}

export const Route = createFileRoute("/api/public/push/engagement")({
  server: {
    handlers: {
      GET: async () =>
        Response.json({ ok: true, hint: "POST with apikey header to run engagement engine" }),
      POST: async ({ request }) => {
        const apikey = request.headers.get("apikey") || request.headers.get("x-apikey");
        const expected = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!expected || apikey !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

        const now = Date.now();

        // 1. tutti i device sottoscritti (sub più recente per device)
        const { data: allSubs, error: subsErr } = await supabaseAdmin
          .from("push_subscriptions")
          .select("device_id, endpoint, p256dh, auth, created_at, updated_at")
          .order("updated_at", { ascending: false });
        if (subsErr) {
          return Response.json({ ok: false, error: subsErr.message }, { status: 500 });
        }

        const deviceMap = new Map<string, (typeof allSubs)[number]>();
        const installedAt = new Map<string, number>();
        for (const s of allSubs ?? []) {
          if (!deviceMap.has(s.device_id)) deviceMap.set(s.device_id, s);
          const t = new Date(s.created_at).getTime();
          const cur = installedAt.get(s.device_id);
          if (cur === undefined || t < cur) installedAt.set(s.device_id, t);
        }
        if (deviceMap.size === 0) return Response.json({ ok: true, processed: 0, sent: 0 });

        const deviceIds = Array.from(deviceMap.keys());

        // 2. dati reminders cloud per categoria + età
        const { data: cloudRem } = await supabaseAdmin
          .from("reminders_cloud")
          .select("device_id, category, date, created_at")
          .in("device_id", deviceIds);

        const remByDevice = new Map<string, { category: string | null; date: string | null; created_at: string }[]>();
        for (const r of cloudRem ?? []) {
          const arr = remByDevice.get(r.device_id) ?? [];
          arr.push({ category: r.category, date: r.date, created_at: r.created_at });
          remByDevice.set(r.device_id, arr);
        }

        // 3. onboarding step log
        const { data: onbLogs } = await supabaseAdmin
          .from("onboarding_push_log")
          .select("device_id, step")
          .in("device_id", deviceIds);
        const onboardingMax = new Map<string, number>();
        for (const l of onbLogs ?? []) {
          onboardingMax.set(l.device_id, Math.max(onboardingMax.get(l.device_id) ?? 0, l.step));
        }

        // 4. engagement log: ultimo sent + ultimi 2 status + sent nudges
        const { data: engLogs } = await supabaseAdmin
          .from("engagement_log")
          .select("device_id, nudge_id, status, sent_at")
          .in("device_id", deviceIds)
          .order("sent_at", { ascending: false });
        const lastSentByDevice = new Map<string, number>();
        const sentNudgesByDevice = new Map<string, Set<NudgeId>>();
        const lastTwoStatusesByDevice = new Map<string, string[]>();
        for (const l of engLogs ?? []) {
          const t = new Date(l.sent_at).getTime();
          if (l.status === "sent") {
            const cur = lastSentByDevice.get(l.device_id);
            if (cur === undefined || t > cur) lastSentByDevice.set(l.device_id, t);
            const set = sentNudgesByDevice.get(l.device_id) ?? new Set<NudgeId>();
            set.add(l.nudge_id as NudgeId);
            sentNudgesByDevice.set(l.device_id, set);
          }
          // ultimi 2 stati (skippando 'sent', interessano solo le risposte utente)
          if (l.status === "opened" || l.status === "dismissed") {
            const arr = lastTwoStatusesByDevice.get(l.device_id) ?? [];
            if (arr.length < 2) {
              arr.push(l.status);
              lastTwoStatusesByDevice.set(l.device_id, arr);
            }
          }
        }

        // 5. notifiche reminder reali nelle ultime 24h (skip se troppo recente)
        const since24h = new Date(now - 24 * HOUR).toISOString();
        const { data: realNotifs } = await supabaseAdmin
          .from("notification_log")
          .select("endpoint, reminder_id, created_at")
          .gte("created_at", since24h)
          .like("status", "sent_%");
        const endpointToDevice = new Map<string, string>();
        for (const [did, sub] of deviceMap) endpointToDevice.set(sub.endpoint, did);
        const realNotifRecent = new Set<string>();
        for (const n of realNotifs ?? []) {
          if (!n.reminder_id) continue;
          if (n.reminder_id.startsWith("onboarding-") || n.reminder_id.startsWith("engagement-")) continue;
          const did = n.endpoint ? endpointToDevice.get(n.endpoint) : undefined;
          if (did) realNotifRecent.add(did);
        }

        const vapid = await loadVapid();
        const skipReasons: Record<string, number> = {};
        const bump = (k: string) => (skipReasons[k] = (skipReasons[k] ?? 0) + 1);
        let processed = 0;
        let sent = 0;
        const errors: string[] = [];

        for (const deviceId of deviceIds) {
          processed += 1;

          // Stop globali
          const lastSent = lastSentByDevice.get(deviceId);
          if (lastSent && now - lastSent < COOLDOWN_MS) {
            bump("cooldown");
            continue;
          }
          const onbMax = onboardingMax.get(deviceId) ?? 0;
          // onboarding ancora aperto: step inviati ma < 4 → priorità onboarding
          if (onbMax > 0 && onbMax < 4) {
            bump("onboarding_active");
            continue;
          }
          const lastTwo = lastTwoStatusesByDevice.get(deviceId) ?? [];
          if (lastTwo.length >= 2 && lastTwo.every((s) => s === "dismissed")) {
            bump("dismiss_stop");
            continue;
          }
          if (realNotifRecent.has(deviceId)) {
            bump("real_notif_24h");
            continue;
          }

          const rems = remByDevice.get(deviceId) ?? [];
          const todayMs = now;
          const in7d = todayMs + 7 * DAY;
          const hasUpcoming = rems.some((r) => {
            if (!r.date) return false;
            const t = new Date(r.date + "T00:00:00").getTime();
            return !Number.isNaN(t) && t >= todayMs && t <= in7d;
          });
          const oldest = rems.reduce<number | null>((acc, r) => {
            const t = new Date(r.created_at).getTime();
            if (Number.isNaN(t)) return acc;
            return acc === null || t < acc ? t : acc;
          }, null);

          const ctx: DeviceCtx = {
            deviceId,
            installedAt: installedAt.get(deviceId) ?? now,
            remindersCount: rems.length,
            hasUpcomingNext7d: hasUpcoming,
            hasAuto: rems.some((r) => r.category === "auto"),
            hasDocs: rems.some((r) => r.category === "documenti"),
            oldestReminderCreatedAt: oldest,
            lastEngagementSentAt: lastSent ?? null,
            lastTwoEngagementStatuses: lastTwo,
            sentNudgeIds: sentNudgesByDevice.get(deviceId) ?? new Set(),
            onboardingActive: false,
            realNotificationLast24h: false,
          };

          const nudgeId = pickNudge(ctx, now);
          if (!nudgeId) {
            bump("no_match");
            continue;
          }

          const text = randomText(nudgeId);
          const sub = deviceMap.get(deviceId)!;

          try {
            const wpSub: WPSubscription = {
              endpoint: sub.endpoint,
              expirationTime: null,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            };
            const payload = await buildPushPayload(
              {
                data: JSON.stringify({
                  title: text.title,
                  body: text.body,
                  tag: `engagement-${nudgeId}`,
                  url: "/",
                  nudgeId,
                  deviceId,
                }),
                options: { ttl: 300, urgency: "normal" },
              },
              wpSub,
              vapid,
            );
            const res = await fetch(sub.endpoint, payload as unknown as RequestInit);
            if (res.ok) {
              sent += 1;
              await supabaseAdmin.from("engagement_log").insert({
                device_id: deviceId,
                nudge_id: nudgeId,
                status: "sent",
              });
              await supabaseAdmin.from("notification_log").insert({
                reminder_id: `engagement-${nudgeId}`,
                endpoint: sub.endpoint,
                status: `sent_${res.status}`,
              });
            } else {
              const text = await res.text().catch(() => "");
              errors.push(`${res.status}`);
              await supabaseAdmin.from("engagement_log").insert({
                device_id: deviceId,
                nudge_id: nudgeId,
                status: "failed",
              });
              await supabaseAdmin.from("notification_log").insert({
                reminder_id: `engagement-${nudgeId}`,
                endpoint: sub.endpoint,
                status: `http_${res.status}`,
                error: text.slice(0, 500),
              });
              if (res.status === 404 || res.status === 410) {
                await supabaseAdmin
                  .from("push_subscriptions")
                  .delete()
                  .eq("endpoint", sub.endpoint);
              }
            }
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : String(e);
            errors.push(msg);
            await supabaseAdmin.from("notification_log").insert({
              reminder_id: `engagement-${nudgeId}`,
              endpoint: sub.endpoint,
              status: "exception",
              error: msg.slice(0, 500),
            });
          }
        }

        return Response.json({
          ok: true,
          processed,
          sent,
          skip: skipReasons,
          errors: errors.slice(0, 10),
        });
      },
    },
  },
});
