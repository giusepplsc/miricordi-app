// Cron-invoked endpoint that picks reminders due in the past minute and
// fans them out to all push subscriptions for the owning device.

import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { computeNextFireAt } from "@/lib/next-fire";
import {
  buildPushPayload,
  type PushSubscription as WPSubscription,
} from "@block65/webcrypto-web-push";
import { loadVapid } from "@/lib/vapid.server";
import { pickPhrase, type Intent } from "@/lib/intents";

const TITLE_STOP_WORDS = new Set([
  "del",
  "della",
  "dello",
  "dei",
  "degli",
  "delle",
  "con",
  "per",
  "promemoria",
  "ricorda",
  "ricordati",
  "dimenticare",
]);

function titleFingerprint(title: string) {
  const tokens = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 2 && !TITLE_STOP_WORDS.has(token))
    .sort();
  return tokens.join("|") || title.trim().toLowerCase();
}

export const Route = createFileRoute("/api/public/push/dispatch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apikey = request.headers.get("apikey") || request.headers.get("x-apikey");
        const expected = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!expected || apikey !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

        const now = new Date();
        const windowStart = new Date(now.getTime() - 5 * 60_000); // 5 min lookback

        const { data: due, error } = await supabaseAdmin
          .from("reminders_cloud")
          .select("*")
          .not("next_fire_at", "is", null)
          .lte("next_fire_at", now.toISOString())
          .gte("next_fire_at", windowStart.toISOString());

        if (error) {
          return Response.json({ ok: false, error: error.message }, { status: 500 });
        }

        const vapid = await loadVapid();

        let processed = 0;
        let sent = 0;
        const errors: string[] = [];
        const processedReminderKeys = new Set<string>();

        for (const r of due ?? []) {
          processed += 1;

          const scheduledFireAt = r.next_fire_at as string; // ISO

          const nextDate = computeNextFireAt(
            {
              date: r.date ?? undefined,
              time: r.time ?? undefined,
              notify: undefined,
              repeat: (r.repeat ?? "Mai") as never,
              repeatDays: r.repeat_days ?? undefined,
            },
            r.tz || "UTC",
            new Date(now.getTime() + 60_000),
          );

          await supabaseAdmin
            .from("reminders_cloud")
            .update({ next_fire_at: nextDate?.toISOString() ?? null })
            .eq("id", r.id);

          const reminderKey = [
            r.device_id,
            r.date ?? "",
            r.time ?? "",
            titleFingerprint(r.title ?? ""),
          ].join("|");
          if (processedReminderKeys.has(reminderKey)) {
            await supabaseAdmin.from("notification_log").insert({
              reminder_id: r.id,
              status: "skipped_duplicate",
            });
            continue;
          }
          processedReminderKeys.add(reminderKey);

          // Safety net: collapse any stale duplicate subscriptions for this
          // device, keeping only the most-recently-updated endpoint.
          const { data: allSubs } = await supabaseAdmin
            .from("push_subscriptions")
            .select("endpoint, p256dh, auth, updated_at")
            .eq("device_id", r.device_id)
            .order("updated_at", { ascending: false });

          const subs = (allSubs ?? []).slice(0, 1);
          const stale = (allSubs ?? []).slice(1);
          if (stale.length) {
            await supabaseAdmin
              .from("push_subscriptions")
              .delete()
              .in("endpoint", stale.map((s) => s.endpoint));
          }

          if (subs.length === 0) {
            await supabaseAdmin.from("notification_log").insert({
              reminder_id: r.id,
              status: "no_subscriptions",
            });
            continue;
          }

          const intent = (r.intent ?? null) as Intent | null;
          const rawTitle = r.title ?? "";
          // Title pulito per il lockscreen iOS: rimuoviamo prefissi verbosi
          // ("Ricordati di…", "Promemoria:") così il titolo resta corto e
          // leggibile in un secondo. iOS mostra già automaticamente il nome
          // dell'app accanto alla notifica — non lo aggiungiamo mai noi.
          const cleanTitle = (() => {
            let t = rawTitle.trim();
            t = t.replace(
              /^(ricordati di comprare|ricordati di|ricordati|ricorda di|ricorda|non dimenticare di|non dimenticare|promemoria:?)\s*/i,
              "",
            );
            t = t.replace(/^[\s:\-–—…\.]+/, "").trim();
            if (t && t !== rawTitle) t = t.charAt(0).toUpperCase() + t.slice(1);
            return t || rawTitle;
          })();
          // Regola UX: il BODY deve sempre essere una frase umana e gentile.
          // - Nota lunga (frase vera, >30 char o con punteggiatura) → body.
          // - Nota breve (es. "Mamma", "Luca", "F24") → è contesto, va nel
          //   titolo ("Compleanno · Mamma") e il body resta la frase dinamica.
          // - Nessuna nota → solo frase dinamica.
          // Evita notifiche "database-like" tipo title="Compleanno" body="Mamma".
          const noteBody = (r.note ?? "").trim();
          const isLongNote = noteBody.length > 30 || /[.!?]/.test(noteBody);
          let finalTitle = cleanTitle;
          let finalBody: string;
          if (noteBody && isLongNote) {
            finalBody = noteBody;
          } else {
            if (noteBody && !cleanTitle.toLowerCase().includes(noteBody.toLowerCase())) {
              finalTitle = `${cleanTitle} · ${noteBody}`;
            }
            finalBody = pickPhrase(intent, rawTitle, r.category);
          }

          // Lista della spesa: titolo caldo + dinamico in base al numero
          // di prodotti, body morbido che invita senza essere tecnico.
          if (r.id === "shopping-list-reminder") {
            const m = noteBody.match(/(\d+)/);
            const count = m ? Number(m[1]) : 0;
            const titlesWithCount = [
              `🛒 Hai ${count} cose da comprare`,
              "🛒 La tua lista ti aspetta",
              "🛒 Ti manca qualcosa?",
            ];
            const titlesNoCount = [
              "🛒 La tua lista ti aspetta",
              "🛒 Ti manca qualcosa?",
            ];
            const pool = count > 0 ? titlesWithCount : titlesNoCount;
            finalTitle = pool[Math.floor(Math.random() * pool.length)];
            const bodies = [
              "📝 Meglio segnarlo subito.",
              "✓ La tua lista ti aspetta.",
              "🛒 Ti manca qualcosa?",
            ];
            finalBody = bodies[Math.floor(Math.random() * bodies.length)];
          }
          const body = finalBody;

          for (const s of subs) {
            // Idempotency: skip if we already logged a successful send for this
            // reminder + endpoint at/after the scheduled fire instant.
            const sinceIso = new Date(new Date(scheduledFireAt).getTime() - 60_000).toISOString();
            const { data: prior } = await supabaseAdmin
              .from("notification_log")
              .select("id")
              .eq("reminder_id", r.id)
              .eq("endpoint", s.endpoint)
              .like("status", "sent_%")
              .gte("created_at", sinceIso)
              .limit(1);
            if (prior && prior.length > 0) continue;

            try {
              const sub: WPSubscription = {
                endpoint: s.endpoint,
                expirationTime: null,
                keys: { p256dh: s.p256dh, auth: s.auth },
              };
              const targetUrl = r.id === "shopping-list-reminder" ? "/spesa" : `/reminder/${r.id}`;
              const payload = await buildPushPayload(
                {
                  data: JSON.stringify({
                    title: finalTitle,
                    body,
                    tag: r.id,
                    url: targetUrl,
                  }),
                  options: { ttl: 300, urgency: "high" },
                },
                sub,
                vapid,
              );
              const res = await fetch(s.endpoint, payload as unknown as RequestInit);
              if (res.ok) {
                sent += 1;
                await supabaseAdmin.from("notification_log").insert({
                  reminder_id: r.id, endpoint: s.endpoint, status: `sent_${res.status}`,
                });
              } else {
                const text = await res.text().catch(() => "");
                await supabaseAdmin.from("notification_log").insert({
                  reminder_id: r.id, endpoint: s.endpoint, status: `http_${res.status}`, error: text.slice(0, 500),
                });
                if (res.status === 404 || res.status === 410) {
                  await supabaseAdmin.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
                }
                errors.push(`${res.status}`);
              }
            } catch (e: unknown) {
              const msg = e instanceof Error ? e.message : String(e);
              errors.push(msg);
              await supabaseAdmin.from("notification_log").insert({
                reminder_id: r.id, endpoint: s.endpoint, status: "exception", error: msg.slice(0, 500),
              });
            }
          }
        }

        return Response.json({ ok: true, processed, sent, errors: errors.slice(0, 10) });
      },
      GET: async () => Response.json({ ok: true, hint: "POST with apikey header to dispatch" }),
    },
  },
});
