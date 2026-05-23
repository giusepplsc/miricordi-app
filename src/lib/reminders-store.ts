import { useSyncExternalStore } from "react";
import type { CategoryKey } from "./categories";
import { cancelReminder as cancelNotif, scheduleReminder as scheduleNotif } from "./notifications";
import { syncReminder, deleteReminderCloud } from "./push.functions";
import { getDeviceId } from "./device-id";
import type { Intent } from "./intents";
import { showReminderSavedToast, reminderDestination } from "./save-toasts";
import { capture } from "./analytics";
import { markFirstInteraction } from "./activity-tracker";
import {
  hasPassedInstallGate,
  setPendingReminder,
  openInstallGate,
} from "./install-gate";

function tz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function cloudSync(r: StoredReminder) {
  if (typeof window === "undefined") return;
  syncReminder({
    data: {
      id: r.id,
      deviceId: getDeviceId(),
      title: r.title,
      category: r.category ?? null,
      intent: r.intent ?? null,
      date: r.date ?? null,
      time: r.time ?? null,
      notify: r.notify ?? null,
      repeat: r.repeat ?? null,
      repeatDays: r.repeatDays ?? null,
      note: r.note ?? null,
      tz: tz(),
    },
  }).catch((e) => console.warn("[reminders] cloud sync failed", e));
}

export type AddReminderOptions = {
  announce?: boolean;
  sync?: boolean;
  schedule?: boolean;
};

function cloudDelete(id: string) {
  if (typeof window === "undefined") return;
  deleteReminderCloud({ data: { id, deviceId: getDeviceId() } }).catch((e) =>
    console.warn("[reminders] cloud delete failed", e),
  );
}

export type RepeatRule =
  | "Mai"
  | "Ogni giorno"
  | "Ogni settimana"
  | "Ogni mese"
  | "Ogni anno"
  | "Personalizzato";

export type StoredReminder = {
  id: string;
  title: string;
  category: CategoryKey;
  intent?: Intent;
  date?: string; // YYYY-MM-DD
  time?: string; // HH:mm
  notify?: string;
  repeat?: RepeatRule;
  repeatDays?: number[]; // 0=Mon..6=Sun, only when repeat === "Ogni settimana"
  note?: string;
  createdAt: number;
  /** Quando l'utente (o l'auto-cleanup) ha segnato il reminder come fatto. */
  completedAt?: number;
};

const KEY = "miricordi.reminders.v1";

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

function reminderFingerprint(r: Pick<StoredReminder, "title" | "date" | "time">) {
  return `${r.date ?? ""}|${r.time ?? ""}|${titleFingerprint(r.title)}`;
}

function read(): StoredReminder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as StoredReminder[]) : [];
  } catch {
    return [];
  }
}

let state: StoredReminder[] = read();
export function getAllReminders() {
  return state;
}
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function addReminder(
  r: Omit<StoredReminder, "id" | "createdAt">,
  options: AddReminderOptions = {},
) {
  const { announce = true, sync = true, schedule = true } = options;
  // Install gate: blocca la creazione finché MiRicordi non è davvero
  // aggiunta alla Home (standalone). L'onboarding resta libero.
  if (typeof window !== "undefined" && !hasPassedInstallGate()) {
    setPendingReminder({
      args: r as unknown as Record<string, unknown>,
      options: options as unknown as Record<string, unknown>,
    });
    openInstallGate();
    return undefined;
  }
  const duplicate = r.date && r.time
    ? state.find((existing) => !existing.completedAt && reminderFingerprint(existing) === reminderFingerprint(r))
    : undefined;
  if (duplicate) {
    if (announce) showReminderSavedToast(reminderDestination(duplicate.date));
    return duplicate;
  }
  const reminder: StoredReminder = {
    ...r,
    id: `r_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  };
  state = [reminder, ...state];
  persist();
  emit();
  if (schedule) scheduleNotif(reminder, { announce: false });
  if (announce) showReminderSavedToast(reminderDestination(reminder.date));
  if (sync) cloudSync(reminder);
  markFirstInteraction();
  capture("reminder_created", {
    category: reminder.category,
    intent: reminder.intent ?? null,
    has_date: !!reminder.date,
    has_time: !!reminder.time,
    repeat: reminder.repeat ?? "Mai",
    has_note: !!reminder.note,
  });
  return reminder;
}

export function updateReminder(
  id: string,
  patch: Partial<Omit<StoredReminder, "id" | "createdAt">>,
) {
  state = state.map((r) => (r.id === id ? { ...r, ...patch } : r));
  persist();
  emit();
  const updated = state.find((r) => r.id === id);
  if (updated) {
    scheduleNotif(updated, { announce: true });
    cloudSync(updated);
  }
}

export function removeReminder(id: string) {
  const target = state.find((r) => r.id === id);
  state = state.filter((r) => r.id !== id);
  persist();
  emit();
  cancelNotif(id);
  cloudDelete(id);
  if (target) {
    capture("reminder_deleted", {
      category: target.category,
      was_completed: !!target.completedAt,
    });
  }
}

/**
 * Segna un reminder come "fatto" (silenziosamente o esplicitamente).
 * Lo nasconde dalla Home ma lo mantiene nello storico locale.
 * Cancella eventuali notifiche locali ancora in coda.
 */
export function completeReminder(id: string) {
  const now = Date.now();
  let changed = false;
  state = state.map((r) => {
    if (r.id !== id) return r;
    if (r.completedAt) return r;
    changed = true;
    return { ...r, completedAt: now };
  });
  if (!changed) return;
  persist();
  emit();
  cancelNotif(id);
  cloudDelete(id);
  const target = state.find((r) => r.id === id);
  if (target) {
    capture("reminder_completed", {
      category: target.category,
      had_date: !!target.date,
      time_to_complete_ms: now - target.createdAt,
    });
  }
}

export function getReminder(id: string) {
  return state.find((r) => r.id === id);
}

export function duplicateReminder(id: string) {
  const r = state.find((x) => x.id === id);
  if (!r) return undefined;
  return addReminder({
    title: r.title + " (copia)",
    category: r.category,
    date: r.date,
    time: r.time,
    notify: r.notify,
    note: r.note,
  });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  // Cross-tab sync
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      state = read();
      cb();
    }
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

const EMPTY_REMINDERS: StoredReminder[] = [];
const getSnapshot = () => state;
const getServerSnapshot = () => EMPTY_REMINDERS;

export function useReminders() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

const MONTHS = [
  "gennaio",
  "febbraio",
  "marzo",
  "aprile",
  "maggio",
  "giugno",
  "luglio",
  "agosto",
  "settembre",
  "ottobre",
  "novembre",
  "dicembre",
];
const DAYS = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];

export function formatReminderDate(date?: string, time?: string) {
  if (!date) return time ? `Oggi alle ${time}` : "Senza data";
  const d = new Date(date + "T00:00:00");
  if (Number.isNaN(d.getTime())) return date;
  const label = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return time ? `${label} · ${time}` : label;
}

export function formatRelative(date?: string) {
  if (!date) return "Quando vuoi";
  const d = new Date(date + "T00:00:00");
  if (Number.isNaN(d.getTime())) return "";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "Oggi";
  if (diff === 1) return "Domani";
  if (diff === -1) return "Ieri";
  if (diff > 1) return `Tra ${diff} giorni`;
  return `${Math.abs(diff)} giorni fa`;
}
