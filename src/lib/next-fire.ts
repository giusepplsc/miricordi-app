// Isomorphic next-fire calculator for reminders.
// Used by both the local scheduler (browser) and the server dispatch loop.

import type { RepeatRule, StoredReminder } from "./reminders-store";

const NOTIFY_OFFSETS_MIN: Record<string, number> = {
  "Sul momento": 0,
  "10 minuti prima": 10,
  "1 ora prima": 60,
  "1 giorno prima": 60 * 24,
  "1 settimana prima": 60 * 24 * 7,
  "30 giorni prima": 60 * 24 * 30,
};

export function notifyOffsetMinutes(notify?: string): number {
  if (!notify) return 0;
  const m = NOTIFY_OFFSETS_MIN[notify];
  if (typeof m === "number") return m;
  const match = /^(\d+)\s+(minuti|minuto|ore|ora|giorni|giorno|settimane|settimana|mesi|mese)/i.exec(notify);
  if (!match) return 0;
  const n = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (unit.startsWith("minut")) return n;
  if (unit.startsWith("or")) return n * 60;
  if (unit.startsWith("giorn")) return n * 60 * 24;
  if (unit.startsWith("settima")) return n * 60 * 24 * 7;
  if (unit.startsWith("mes")) return n * 60 * 24 * 30;
  return 0;
}

function advance(d: Date, repeat: RepeatRule, repeatDays?: number[]): Date {
  const next = new Date(d.getTime());
  switch (repeat) {
    case "Ogni giorno":
      next.setDate(next.getDate() + 1);
      return next;
    case "Ogni settimana": {
      if (repeatDays && repeatDays.length) {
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

/**
 * Compute the next fire timestamp (as a Date in UTC) for a reminder.
 * The reminder's date+time are interpreted in the given IANA timezone.
 */
export function computeNextFireAt(
  r: Pick<StoredReminder, "date" | "time" | "notify" | "repeat" | "repeatDays">,
  tz: string,
  now: Date = new Date(),
): Date | null {
  if (!r.date) return null;
  const time = r.time && /^\d{2}:\d{2}$/.test(r.time) ? r.time : "09:00";

  // Build a UTC instant for the local datetime in the user's tz.
  const baseUtc = zonedDateToUtc(r.date, time, tz);
  if (!baseUtc) return null;

  const offsetMs = notifyOffsetMinutes(r.notify) * 60_000;
  const repeat: RepeatRule = (r.repeat as RepeatRule) ?? "Mai";

  let occ = new Date(baseUtc.getTime());

  if (repeat === "Ogni settimana" && r.repeatDays && r.repeatDays.length) {
    const jsToMon = (jsDay: number) => (jsDay + 6) % 7;
    for (let i = 0; i < 7; i++) {
      const cand = new Date(baseUtc.getTime());
      cand.setUTCDate(cand.getUTCDate() + i);
      if (r.repeatDays.includes(jsToMon(cand.getUTCDay()))) {
        occ = cand;
        break;
      }
    }
  }

  let fire = occ.getTime() - offsetMs;
  if (fire > now.getTime()) return new Date(fire);

  if (repeat === "Mai" || repeat === "Personalizzato") {
    // Lead-time is in the past, but the actual occurrence may still be in
    // the future — fire at the occurrence time itself instead of dropping it.
    if (occ.getTime() > now.getTime()) return occ;
    return null;
  }

  for (let i = 0; i < 366 * 5; i++) {
    occ = advance(occ, repeat, r.repeatDays);
    fire = occ.getTime() - offsetMs;
    if (fire > now.getTime()) return new Date(fire);
  }
  return null;
}

/**
 * Convert a "YYYY-MM-DD" + "HH:mm" + IANA tz into a UTC Date.
 * Uses Intl to compute the tz offset at that local time.
 */
export function zonedDateToUtc(date: string, time: string, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m || !t) return null;
  const y = +m[1], mo = +m[2], d = +m[3], h = +t[1], mi = +t[2];

  // Start with the wall time treated as UTC, then correct by the tz offset.
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, 0);
  const offsetMin = tzOffsetMinutes(asUtc, tz);
  return new Date(asUtc - offsetMin * 60_000);
}

function tzOffsetMinutes(utcMs: number, tz: string): number {
  // Format the given UTC instant in the target tz, parse parts, treat as UTC,
  // and the difference vs the original instant is the tz offset.
  try {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    const parts = dtf.formatToParts(new Date(utcMs));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    let h = get("hour"); if (h === 24) h = 0;
    const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), h, get("minute"), get("second"));
    return Math.round((asLocal - utcMs) / 60_000);
  } catch {
    return 0;
  }
}
