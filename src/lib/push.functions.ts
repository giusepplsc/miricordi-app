// Server functions for push subscription management and reminder cloud sync.
// All operations use the admin (service-role) Supabase client because the app
// has no per-user auth yet — access is bound to a client-supplied device_id.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { computeNextFireAt, notifyOffsetMinutes } from "./next-fire";
import { buildPushPayload, type PushSubscription as WPSubscription } from "@block65/webcrypto-web-push";
import { loadVapid, loadVapidPublic } from "./vapid.server";

export const getVapidPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  return { key: await loadVapidPublic() };
});

// Diagnostic snapshot for a device: subscriptions, reminders cloud, recent log.
export const getPushDiagnostics = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ deviceId: z.string().min(1).max(128) }).parse(d))
  .handler(async ({ data }) => {
    const [{ data: subs }, { data: reminders }, { data: log }] = await Promise.all([
      supabaseAdmin
        .from("push_subscriptions")
        .select("endpoint, user_agent, created_at, updated_at")
        .eq("device_id", data.deviceId)
        .order("updated_at", { ascending: false }),
      supabaseAdmin
        .from("reminders_cloud")
        .select("id, title, next_fire_at, repeat, tz")
        .eq("device_id", data.deviceId)
        .order("next_fire_at", { ascending: true })
        .limit(20),
      supabaseAdmin
        .from("notification_log")
        .select("created_at, status, error, endpoint, reminder_id")
        .order("created_at", { ascending: false })
        .limit(15),
    ]);
    return {
      subscriptions: subs ?? [],
      reminders: reminders ?? [],
      log: log ?? [],
      now: new Date().toISOString(),
    };
  });

// Schedule a real cloud reminder N minutes from now for end-to-end push testing.
export const scheduleTestReminder = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({
      deviceId: z.string().min(1).max(128),
      minutesFromNow: z.number().int().min(1).max(60).default(2),
      tz: z.string().min(1).max(64),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const fireAt = new Date(Date.now() + data.minutesFromNow * 60_000);
    const id = `test_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const { error } = await supabaseAdmin.from("reminders_cloud").upsert({
      id,
      device_id: data.deviceId,
      title: `Test push +${data.minutesFromNow}min`,
      category: "personalizzato",
      date: fireAt.toISOString().slice(0, 10),
      time: fireAt.toTimeString().slice(0, 5),
      notify_offset_min: 0,
      repeat: "Mai",
      tz: data.tz,
      next_fire_at: fireAt.toISOString(),
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true, id, fireAt: fireAt.toISOString() };
  });

const SubscriptionSchema = z.object({
  deviceId: z.string().min(1).max(128),
  endpoint: z.string().url().max(2048),
  p256dh: z.string().min(1).max(512),
  auth: z.string().min(1).max(512),
  userAgent: z.string().max(512).optional(),
});

export const savePushSubscription = createServerFn({ method: "POST" })
  .inputValidator((d) => SubscriptionSchema.parse(d))
  .handler(async ({ data }) => {
    // Enforce one active subscription per device: drop any prior endpoints
    // registered to this device before upserting the new one. This prevents
    // duplicate pushes after VAPID rotation or re-enable.
    await supabaseAdmin
      .from("push_subscriptions")
      .delete()
      .eq("device_id", data.deviceId)
      .neq("endpoint", data.endpoint);

    const { error } = await supabaseAdmin
      .from("push_subscriptions")
      .upsert(
        {
          device_id: data.deviceId,
          endpoint: data.endpoint,
          p256dh: data.p256dh,
          auth: data.auth,
          user_agent: data.userAgent ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "endpoint" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePushSubscription = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ endpoint: z.string().url() }).parse(d))
  .handler(async ({ data }) => {
    const { error } = await supabaseAdmin
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", data.endpoint);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const ReminderSyncSchema = z.object({
  id: z.string().min(1).max(64),
  deviceId: z.string().min(1).max(128),
  title: z.string().min(1).max(255),
  category: z.string().max(64).optional().nullable(),
  intent: z.string().max(64).optional().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  notify: z.string().max(64).optional().nullable(),
  repeat: z.string().max(32).optional().nullable(),
  repeatDays: z.array(z.number().int().min(0).max(6)).optional().nullable(),
  note: z.string().max(2000).optional().nullable(),
  tz: z.string().min(1).max(64),
});

export const syncReminder = createServerFn({ method: "POST" })
  .inputValidator((d) => ReminderSyncSchema.parse(d))
  .handler(async ({ data }) => {
    const repeat = data.repeat || "Mai";
    const next = computeNextFireAt(
      {
        date: data.date ?? undefined,
        time: data.time ?? undefined,
        notify: data.notify ?? undefined,
        repeat: repeat as never,
        repeatDays: data.repeatDays ?? undefined,
      },
      data.tz,
    );

    const row = {
      id: data.id,
      device_id: data.deviceId,
      title: data.title,
      category: data.category ?? null,
      intent: data.intent ?? null,
      date: data.date ?? null,
      time: data.time ?? null,
      notify_offset_min: notifyOffsetMinutes(data.notify ?? undefined),
      repeat,
      repeat_days: data.repeatDays ?? null,
      note: data.note ?? null,
      tz: data.tz,
      next_fire_at: next?.toISOString() ?? null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabaseAdmin
      .from("reminders_cloud")
      .upsert(row, { onConflict: "id" });
    if (error) throw new Error(error.message);
    return { ok: true, nextFireAt: next?.toISOString() ?? null };
  });

export const deleteReminderCloud = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().min(1).max(64), deviceId: z.string().min(1).max(128) }).parse(d))
  .handler(async ({ data }) => {
    const { error } = await supabaseAdmin
      .from("reminders_cloud")
      .delete()
      .eq("id", data.id)
      .eq("device_id", data.deviceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const sendTestPush = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ deviceId: z.string().min(1).max(128) }).parse(d))
  .handler(async ({ data }) => {
    const { data: subs, error } = await supabaseAdmin
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .eq("device_id", data.deviceId);
    if (error) throw new Error(error.message);
    if (!subs || subs.length === 0) {
      return { ok: false, sent: 0, message: "Nessuna subscription registrata per questo dispositivo." };
    }

    const vapid = await loadVapid();

    let sent = 0;
    const errors: string[] = [];
    for (const s of subs) {
      try {
        const sub: WPSubscription = {
          endpoint: s.endpoint,
          expirationTime: null,
          keys: { p256dh: s.p256dh, auth: s.auth },
        };
        const payload = await buildPushPayload(
          {
            data: JSON.stringify({
              title: "Test push reale ✅",
              body: "La consegna server-side funziona, anche con app chiusa.",
              tag: "test-push",
              url: "/profilo",
            }),
            options: { ttl: 60, urgency: "high" },
          },
          sub,
          vapid,
        );
        const res = await fetch(s.endpoint, payload as unknown as RequestInit);
        if (res.ok) sent += 1;
        else errors.push(`${res.status} ${await res.text().catch(() => "")}`);
      } catch (e: unknown) {
        errors.push(e instanceof Error ? e.message : String(e));
      }
    }
    return { ok: sent > 0, sent, errors };
  });

const WeatherPushSchema = z.object({
  deviceId: z.string().min(1).max(128),
  key: z.enum(["rain", "heat", "cold", "wind"]),
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(280),
});

// Push contestuale meteo: max 1 al giorno per device, dedup via notification_log.
export const sendWeatherAdvicePush = createServerFn({ method: "POST" })
  .inputValidator((d) => WeatherPushSchema.parse(d))
  .handler(async ({ data }) => {
    const reminderId = `weather:${data.key}:${new Date().toISOString().slice(0, 10)}`;

    // Dedup: già inviato una notifica meteo oggi a questo device?
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const { data: recent } = await supabaseAdmin
      .from("notification_log")
      .select("reminder_id, status, created_at")
      .gte("created_at", startOfDay.toISOString())
      .like("reminder_id", "weather:%")
      .eq("status", "sent");
    if (recent && recent.length > 0) {
      return { ok: true, sent: 0, dedup: true };
    }

    const { data: subs } = await supabaseAdmin
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .eq("device_id", data.deviceId);
    if (!subs || subs.length === 0) return { ok: false, sent: 0, message: "no_subscription" };

    const vapid = await loadVapid();
    let sent = 0;
    const errors: string[] = [];
    for (const s of subs) {
      try {
        const sub: WPSubscription = {
          endpoint: s.endpoint,
          expirationTime: null,
          keys: { p256dh: s.p256dh, auth: s.auth },
        };
        const payload = await buildPushPayload(
          {
            data: JSON.stringify({
              title: data.title,
              body: data.body,
              tag: reminderId,
              url: "/",
            }),
            options: { ttl: 6 * 3600, urgency: "normal" },
          },
          sub,
          vapid,
        );
        const res = await fetch(s.endpoint, payload as unknown as RequestInit);
        if (res.ok) {
          sent += 1;
          await supabaseAdmin.from("notification_log").insert({
            reminder_id: reminderId,
            endpoint: s.endpoint,
            status: "sent",
          });
        } else {
          errors.push(`${res.status}`);
        }
      } catch (e: unknown) {
        errors.push(e instanceof Error ? e.message : String(e));
      }
    }
    return { ok: sent > 0, sent, errors };
  });
