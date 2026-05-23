// Cron-invoked endpoint per la sequenza di onboarding push (4 step).
// Per ogni device:
//   - se ha QUALSIASI reminder in reminders_cloud → STOP (vera interazione)
//   - se ha già ricevuto step 4 → STOP definitivo
//   - altrimenti, per il primo step non ancora inviato il cui delay è
//     scaduto, invia la notifica e logga in onboarding_push_log
//
// Testi fissi (no rotazione, sono semanticamente diversi).

import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  buildPushPayload,
  type PushSubscription as WPSubscription,
} from "@block65/webcrypto-web-push";
import { loadVapid } from "@/lib/vapid.server";

const STEPS: { step: number; delayMs: number; title: string; body: string }[] = [
  {
    step: 1,
    delayMs: 6 * 60 * 60 * 1000,
    title: "Pronti per iniziare ✨",
    body: "Aggiungi la prima cosa da ricordare.",
  },
  {
    step: 2,
    delayMs: 24 * 60 * 60 * 1000,
    title: "Un promemoria al volo 🛒",
    body: "Prova un appunto veloce o una lista della spesa.",
  },
  {
    step: 3,
    delayMs: 4 * 24 * 60 * 60 * 1000,
    title: "Tutto in un solo posto 😊",
    body: "Scadenze, spesa e ricorrenze: ordinate per te.",
  },
  {
    step: 4,
    delayMs: 10 * 24 * 60 * 60 * 1000,
    title: "Siamo qui quando serve ✨",
    body: "Quando ti servirà, noi ce lo ricorderemo.",
  },
];


export const Route = createFileRoute("/api/public/push/onboarding")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apikey = request.headers.get("apikey") || request.headers.get("x-apikey");
        const expected = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!expected || apikey !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

        // Tutti i device sottoscritti, raggruppati per device_id (sub più recente).
        const { data: allSubs, error: subsErr } = await supabaseAdmin
          .from("push_subscriptions")
          .select("device_id, endpoint, p256dh, auth, created_at, updated_at")
          .order("updated_at", { ascending: false });

        if (subsErr) {
          return Response.json({ ok: false, error: subsErr.message }, { status: 500 });
        }

        // Mappa device → sub più recente (la prima vista grazie all'order desc)
        const deviceMap = new Map<string, typeof allSubs[number]>();
        // Mappa device → installedAt (created_at del sub più vecchio)
        const installedAt = new Map<string, number>();
        for (const s of allSubs ?? []) {
          if (!deviceMap.has(s.device_id)) deviceMap.set(s.device_id, s);
          const t = new Date(s.created_at).getTime();
          const cur = installedAt.get(s.device_id);
          if (cur === undefined || t < cur) installedAt.set(s.device_id, t);
        }

        if (deviceMap.size === 0) {
          return Response.json({ ok: true, processed: 0, sent: 0 });
        }

        const deviceIds = Array.from(deviceMap.keys());

        // Device con interazione vera (almeno 1 reminder in cloud) → STOP
        const { data: cloudRem } = await supabaseAdmin
          .from("reminders_cloud")
          .select("device_id")
          .in("device_id", deviceIds);
        const interacted = new Set((cloudRem ?? []).map((r) => r.device_id));

        // Step già inviati per device
        const { data: logs } = await supabaseAdmin
          .from("onboarding_push_log")
          .select("device_id, step")
          .in("device_id", deviceIds);
        const sentSteps = new Map<string, Set<number>>();
        for (const l of logs ?? []) {
          const set = sentSteps.get(l.device_id) ?? new Set<number>();
          set.add(l.step);
          sentSteps.set(l.device_id, set);
        }

        const vapid = await loadVapid();
        const now = Date.now();
        let processed = 0;
        let sent = 0;
        const errors: string[] = [];

        for (const deviceId of deviceIds) {
          processed += 1;
          if (interacted.has(deviceId)) continue;

          const sub = deviceMap.get(deviceId)!;
          const installed = installedAt.get(deviceId) ?? new Date(sub.created_at).getTime();
          const ageMs = now - installed;
          const sentSet = sentSteps.get(deviceId) ?? new Set<number>();

          if (sentSet.has(4)) continue; // sequenza chiusa

          // Trova il primo step non ancora inviato, in ordine, il cui delay è
          // già scaduto. Saltiamo step "passati" (es. se l'utente è già a +5g
          // e nessuno step è ancora stato inviato, andiamo direttamente al
          // più alto disponibile).
          let target: typeof STEPS[number] | null = null;
          for (const s of STEPS) {
            if (sentSet.has(s.step)) continue;
            if (ageMs < s.delayMs) break; // gli step seguenti hanno delay maggiori
            target = s; // continua a salire finché possibile
          }
          if (!target) continue;

          try {
            const wpSub: WPSubscription = {
              endpoint: sub.endpoint,
              expirationTime: null,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            };
            const payload = await buildPushPayload(
              {
                data: JSON.stringify({
                  title: target.title,
                  body: target.body,
                  tag: `onboarding-${target.step}`,
                  url: "/",
                }),
                options: { ttl: 300, urgency: "normal" },
              },
              wpSub,
              vapid,
            );
            const res = await fetch(sub.endpoint, payload as unknown as RequestInit);
            if (res.ok) {
              sent += 1;
              await supabaseAdmin.from("onboarding_push_log").insert({
                device_id: deviceId,
                step: target.step,
              });
              await supabaseAdmin.from("notification_log").insert({
                reminder_id: `onboarding-${target.step}`,
                endpoint: sub.endpoint,
                status: `sent_${res.status}`,
              });
            } else {
              const text = await res.text().catch(() => "");
              errors.push(`${res.status}`);
              await supabaseAdmin.from("notification_log").insert({
                reminder_id: `onboarding-${target.step}`,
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
              reminder_id: `onboarding-${target.step}`,
              endpoint: sub.endpoint,
              status: "exception",
              error: msg.slice(0, 500),
            });
          }
        }

        return Response.json({ ok: true, processed, sent, errors: errors.slice(0, 10) });
      },
      GET: async () =>
        Response.json({ ok: true, hint: "POST with apikey header to run onboarding sequence" }),
    },
  },
});
