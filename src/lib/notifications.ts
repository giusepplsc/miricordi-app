// Local notification scheduler for reminders.
// Uses the browser Notification API + setTimeout. Schedules persist across
// reloads because they are recomputed from the reminders store on boot.
// Push/cloud delivery (when the app is fully closed on web) is intentionally
// out of scope here — this layer is "local first".

import { toast } from "sonner";
import type { RepeatRule, StoredReminder } from "./reminders-store";

const DEBUG = true;
function dbg(...args: unknown[]) {
  if (DEBUG) console.log("[reminder-sched]", ...args);
}

const MAX_TIMEOUT = 2_147_000_000; // ~24.8 days, below setTimeout's int32 cap

const NOTIFY_OFFSETS_MIN: Record<string, number> = {
  "Sul momento": 0,
  "10 minuti prima": 10,
  "1 ora prima": 60,
  "1 giorno prima": 60 * 24,
  "1 settimana prima": 60 * 24 * 7,
  "30 giorni prima": 60 * 24 * 30,
};

function notifyOffsetMs(notify?: string): number {
  if (!notify) return 0;
  const m = NOTIFY_OFFSETS_MIN[notify];
  if (typeof m === "number") return m * 60_000;
  // Fallback: try to parse "<n> <unit> prima"
  const match = /^(\d+)\s+(minuti|minuto|ore|ora|giorni|giorno|settimane|settimana|mesi|mese)/i.exec(notify);
  if (!match) return 0;
  const n = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (unit.startsWith("minut")) return n * 60_000;
  if (unit.startsWith("or")) return n * 3_600_000;
  if (unit.startsWith("giorn")) return n * 86_400_000;
  if (unit.startsWith("settima")) return n * 7 * 86_400_000;
  if (unit.startsWith("mes")) return n * 30 * 86_400_000;
  return 0;
}

function baseDate(r: StoredReminder): Date | null {
  if (!r.date) return null;
  const time = r.time && /^\d{2}:\d{2}$/.test(r.time) ? r.time : "09:00";
  const d = new Date(`${r.date}T${time}:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Advance a Date by one repeat step.
function advance(d: Date, repeat: RepeatRule, repeatDays?: number[]): Date {
  const next = new Date(d.getTime());
  switch (repeat) {
    case "Ogni giorno":
      next.setDate(next.getDate() + 1);
      return next;
    case "Ogni settimana": {
      if (repeatDays && repeatDays.length) {
        // repeatDays uses 0=Mon..6=Sun; JS getDay: 0=Sun..6=Sat
        const jsToMon = (jsDay: number) => (jsDay + 6) % 7;
        for (let i = 1; i <= 7; i++) {
          const cand = new Date(d.getTime());
          cand.setDate(cand.getDate() + i);
          if (repeatDays.includes(jsToMon(cand.getDay()))) return cand;
        }
      }
      next.setDate(next.getDate() + 7);
      return next;
    }
    case "Ogni mese":
      next.setMonth(next.getMonth() + 1);
      return next;
    case "Ogni anno":
      next.setFullYear(next.getFullYear() + 1);
      return next;
    default:
      return next;
  }
}

// Returns the next fire time (local Date) in the future, or null if none.
function nextFireTime(r: StoredReminder): Date | null {
  const base = baseDate(r);
  if (!base) return null;
  const offset = notifyOffsetMs(r.notify);
  const repeat: RepeatRule = r.repeat ?? "Mai";
  const now = Date.now();

  let occ = new Date(base.getTime());

  // Weekly with specific days: snap to first matching day on/after base
  if (repeat === "Ogni settimana" && r.repeatDays && r.repeatDays.length) {
    const jsToMon = (jsDay: number) => (jsDay + 6) % 7;
    for (let i = 0; i < 7; i++) {
      const cand = new Date(base.getTime());
      cand.setDate(cand.getDate() + i);
      if (r.repeatDays.includes(jsToMon(cand.getDay()))) {
        occ = cand;
        break;
      }
    }
  }

  let fire = occ.getTime() - offset;
  if (fire > now) return new Date(fire);

  if (repeat === "Mai" || repeat === "Personalizzato") return null;

  // Advance until in the future. Cap iterations to avoid pathological loops.
  for (let i = 0; i < 366 * 5; i++) {
    occ = advance(occ, repeat, r.repeatDays);
    fire = occ.getTime() - offset;
    if (fire > now) return new Date(fire);
  }
  return null;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

// Dedup gate: when real push (cloud + service worker) is active, the cron
// dispatcher delivers the notification — we MUST NOT also fire a local
// foreground Notification for the same reminder, otherwise the user sees
// duplicates. This flag is updated by src/lib/push.ts on enable/disable
// and on app boot after reading the current PushSubscription.
let pushActive = false;
export function setPushActive(active: boolean) {
  pushActive = active;
  if (active) {
    // Cancel any local timers — cloud will handle delivery.
    for (const id of Array.from(timers.keys())) cancelReminder(id);
    dbg("push active → local timers cleared");
  }
}
export function isPushActive() { return pushActive; }

import { pickPhrase as pickIntentPhrase } from "./intents";

function pickPhrase(r: StoredReminder): string {
  return pickIntentPhrase(r.intent ?? null, r.title ?? null, r.category ?? null);
}

function show(r: StoredReminder) {
  if (typeof window === "undefined") return;
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    // Regola UX: massimo un concetto per notifica.
    // Se l'utente ha messo una nota la usiamo (è il contesto più utile),
    // altrimenti una frase gentile dalla categoria. Niente concatenazioni.
    const note = r.note?.trim();
    const body = note || pickPhrase(r);
    const opts: NotificationOptions = {
      body,
      tag: r.id,
      icon: "/icon-192.png?v=2",
      badge: "/icon-192.png?v=2",
    };
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (reg && "showNotification" in reg) {
          reg.showNotification(r.title, opts).catch(() => {
            new Notification(r.title, opts);
          });
        } else {
          new Notification(r.title, opts);
        }
      });
    } else {
      new Notification(r.title, opts);
    }
  } catch {
    /* ignore */
  }
}

export function cancelReminder(id: string) {
  const t = timers.get(id);
  if (t) {
    clearTimeout(t);
    timers.delete(id);
  }
}

export function scheduleReminder(r: StoredReminder, opts?: { announce?: boolean }) {
  if (typeof window === "undefined") return;
  cancelReminder(r.id);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const base = baseDate(r);
  const next = nextFireTime(r);
  dbg("schedule", {
    id: r.id,
    title: r.title,
    date: r.date,
    time: r.time,
    notify: r.notify,
    repeat: r.repeat,
    tz,
    nowISO: new Date().toISOString(),
    baseISO: base?.toISOString() ?? null,
    nextFireISO: next?.toISOString() ?? null,
    msUntil: next ? next.getTime() - Date.now() : null,
    permission: "Notification" in window ? Notification.permission : "n/a",
  });
  if (!next) {
    if (opts?.announce) toast.error("Promemoria non programmato (data/ora mancante o nel passato)");
    return;
  }
  if (pushActive) {
    dbg("skip local arm — push cloud active (dedup)", { id: r.id });
    return;
  }
  const msUntil = next.getTime() - Date.now();
  if (opts?.announce) {
    const mins = Math.round(msUntil / 60000);
    toast.success(`Notifica programmata tra ~${mins} min (${next.toLocaleString()})`);
  }
  const arm = (delay: number) => {
    const ms = Math.max(0, Math.min(delay, MAX_TIMEOUT));
    dbg("arm setTimeout", { id: r.id, ms });
    const t = setTimeout(() => {
      const remaining = next.getTime() - Date.now();
      dbg("timer fired", { id: r.id, remaining });
      if (remaining > 1000) {
        arm(remaining);
        return;
      }
      show(r);
      timers.delete(r.id);
      if (r.repeat && r.repeat !== "Mai" && r.repeat !== "Personalizzato") {
        setTimeout(() => scheduleReminder(r), 1500);
      }
    }, ms);
    timers.set(r.id, t);
  };
  arm(msUntil);
}

export function rescheduleAll(reminders: StoredReminder[]) {
  for (const id of Array.from(timers.keys())) cancelReminder(id);
  for (const r of reminders) scheduleReminder(r);
}

export async function ensureNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window)) return "denied";
  if (Notification.permission === "default") {
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  }
  return Notification.permission;
}
