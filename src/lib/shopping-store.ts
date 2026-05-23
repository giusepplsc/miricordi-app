import { useSyncExternalStore } from "react";
import { cancelReminder, scheduleReminder, ensureNotificationPermission, isPushActive } from "./notifications";
import { syncReminder, deleteReminderCloud } from "./push.functions";
import { getDeviceId } from "./device-id";
import type { StoredReminder } from "./reminders-store";
import { markFirstInteraction } from "./activity-tracker";

export type ShoppingItem = {
  id: string;
  name: string;
  emoji: string;
  done: boolean;
  createdAt: number;
};

export type ShoppingState = {
  items: ShoppingItem[];
  savedAt: number | null;
  reminderAt: number | null;
};

const KEY = "shopping-list-v1";
const SAVED_KEY = "shopping-list-savedAt-v1";
const REMINDER_KEY = "shopping-list-reminderAt-v1";
export const SHOPPING_REMINDER_ID = "shopping-list-reminder";

function read(): ShoppingState {
  if (typeof window === "undefined") return { items: [], savedAt: null, reminderAt: null };
  try {
    const raw = localStorage.getItem(KEY);
    const items = raw ? (JSON.parse(raw) as ShoppingItem[]) : [];
    const sa = localStorage.getItem(SAVED_KEY);
    const savedAt = sa ? Number(sa) || null : null;
    const ra = localStorage.getItem(REMINDER_KEY);
    const reminderAt = ra ? Number(ra) || null : null;
    return { items, savedAt, reminderAt };
  } catch {
    return { items: [], savedAt: null, reminderAt: null };
  }
}

let state: ShoppingState = read();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state.items));
    if (state.savedAt) localStorage.setItem(SAVED_KEY, String(state.savedAt));
    else localStorage.removeItem(SAVED_KEY);
    if (state.reminderAt) localStorage.setItem(REMINDER_KEY, String(state.reminderAt));
    else localStorage.removeItem(REMINDER_KEY);
  } catch {
    /* ignore */
  }
}

export function setShoppingItems(items: ShoppingItem[]) {
  state = { ...state, items };
  persist();
  emit();
}

export function markShoppingSaved() {
  state = { ...state, savedAt: Date.now() };
  persist();
  emit();
  markFirstInteraction();
}

function tzName(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
}

function cloudCancelShopping() {
  if (typeof window === "undefined") return;
  deleteReminderCloud({ data: { id: SHOPPING_REMINDER_ID, deviceId: getDeviceId() } })
    .then(() => console.log("[shopping-reminder] cloud cancelled"))
    .catch((e) => console.warn("[shopping-reminder] cloud cancel failed", e));
}

export function clearShoppingSaved() {
  state = { ...state, savedAt: null, reminderAt: null };
  cancelReminder(SHOPPING_REMINDER_ID);
  cloudCancelShopping();
  persist();
  emit();
}

export function deleteShoppingList() {
  cancelReminder(SHOPPING_REMINDER_ID);
  cloudCancelShopping();
  state = { items: [], savedAt: null, reminderAt: null };
  persist();
  emit();
}

function pad(n: number) { return n < 10 ? `0${n}` : `${n}`; }

function buildSyntheticReminder(at: Date, count: number): StoredReminder {
  const date = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  return {
    id: SHOPPING_REMINDER_ID,
    title: "🛒 Lista della spesa",
    category: "famiglia",
    date,
    time,
    notify: "Sul momento",
    repeat: "Mai",
    note: count > 0 ? `${count} prodotti da comprare` : undefined,
    createdAt: Date.now(),
  };
}

export type ShoppingReminderResult =
  | { ok: true; at: number; permission: NotificationPermission; cloudSynced: boolean }
  | { ok: false; reason: "no-date" | "past" | "denied" | "unsupported"; permission?: NotificationPermission };

export async function setShoppingReminder(at: number | null): Promise<ShoppingReminderResult> {
  cancelReminder(SHOPPING_REMINDER_ID);
  state = { ...state, reminderAt: at };
  persist();
  emit();

  if (!at) {
    cloudCancelShopping();
    return { ok: false, reason: "no-date" };
  }

  if (typeof window === "undefined" || !("Notification" in window)) {
    console.warn("[shopping-reminder] Notifications API unsupported");
    return { ok: false, reason: "unsupported" };
  }

  if (at <= Date.now()) {
    console.warn("[shopping-reminder] reminder is in the past", { at, now: Date.now() });
    return { ok: false, reason: "past" };
  }

  const permission = await ensureNotificationPermission().catch(() => Notification.permission);
  const tz = tzName();
  const reminder = buildSyntheticReminder(new Date(at), state.items.length);

  console.log("[shopping-reminder] scheduling", {
    id: SHOPPING_REMINDER_ID,
    reminderDate: new Date(at).toISOString(),
    reminderLocal: new Date(at).toLocaleString(),
    msFromNow: at - Date.now(),
    tz,
    permission,
  });

  if (permission !== "granted") {
    return { ok: false, reason: "denied", permission };
  }

  // Local fallback only when cloud push is not active, to avoid duplicate alerts.
  if (!isPushActive()) scheduleReminder(reminder);

  // Cloud sync — pg_cron + push subscription deliver this even if app is closed.
  let cloudSynced = false;
  try {
    const res = await syncReminder({
      data: {
        id: reminder.id,
        deviceId: getDeviceId(),
        title: reminder.title,
        category: reminder.category,
        intent: null,
        date: reminder.date ?? null,
        time: reminder.time ?? null,
        notify: reminder.notify ?? null,
        repeat: reminder.repeat ?? null,
        repeatDays: null,
        note: reminder.note ?? null,
        tz,
      },
    });
    cloudSynced = true;
    console.log("[shopping-reminder] cloud synced", res);
  } catch (e) {
    console.warn("[shopping-reminder] cloud sync failed (push fallback unavailable)", e);
  }

  return { ok: true, at, permission, cloudSynced };
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === SAVED_KEY || e.key === REMINDER_KEY) {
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

const EMPTY_SHOPPING_STATE: ShoppingState = { items: [], savedAt: null, reminderAt: null };
const getSnapshot = () => state;
const getServerSnapshot = () => EMPTY_SHOPPING_STATE;

export function useShoppingList() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
