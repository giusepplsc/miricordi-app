// Browser-side push subscription helpers + React hook.
// All server I/O goes through createServerFn handlers in push.functions.ts.

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  getVapidPublicKey,
  savePushSubscription,
  deletePushSubscription,
  sendTestPush,
} from "./push.functions";
import { getDeviceId } from "./device-id";
import { setPushActive, rescheduleAll } from "./notifications";
import { getAllReminders } from "./reminders-store";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function bufToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return "";
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function pushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function registerSW(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  // Avoid registering inside Lovable preview iframe to prevent stale caches.
  const inIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  const host = window.location.hostname;
  const isPreviewHost = host.includes("id-preview--") || host.includes("lovableproject.com");
  if (inIframe || isPreviewHost) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch (e) {
    console.error("[push] SW register failed", e);
    return null;
  }
}

export async function getSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return null;
  return reg.pushManager.getSubscription();
}

export async function enablePush(): Promise<{ ok: boolean; reason?: string }> {
  if (!pushSupported()) return { ok: false, reason: "Push non supportato dal browser" };

  if (Notification.permission === "default") {
    const p = await Notification.requestPermission();
    if (p !== "granted") return { ok: false, reason: `Permesso: ${p}` };
  } else if (Notification.permission !== "granted") {
    return { ok: false, reason: `Permesso: ${Notification.permission}` };
  }

  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await registerSW());
  if (!reg) return { ok: false, reason: "Service worker non registrato" };
  await navigator.serviceWorker.ready;

  const { key } = await getVapidPublicKey();
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    // Verify the existing subscription was created with the current VAPID key.
    // If keys were rotated server-side, force re-subscription.
    const currentKey = bufToBase64Url(sub.options.applicationServerKey ?? null);
    if (currentKey !== key) {
      try {
        await sub.unsubscribe();
      } catch {
        ignorePushError();
      }
      sub = null;
    }
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key) as BufferSource,
    });
  }

  const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  const endpoint = json.endpoint ?? sub.endpoint;
  const p256dh = json.keys?.p256dh ?? bufToBase64Url(sub.getKey("p256dh"));
  const auth = json.keys?.auth ?? bufToBase64Url(sub.getKey("auth"));

  await savePushSubscription({
    data: {
      deviceId: getDeviceId(),
      endpoint,
      p256dh,
      auth,
      userAgent: navigator.userAgent,
    },
  });
  setPushActive(true);
  notify();
  return { ok: true };
}

export async function disablePush(): Promise<{ ok: boolean }> {
  const sub = await getSubscription();
  if (sub) {
    try {
      await deletePushSubscription({ data: { endpoint: sub.endpoint } });
    } catch {
      ignorePushError();
    }
    try {
      await sub.unsubscribe();
    } catch {
      ignorePushError();
    }
  }
  setPushActive(false);
  // Re-arm local fallback timers now that cloud is off.
  try {
    rescheduleAll(getAllReminders());
  } catch {
    ignorePushError();
  }
  notify();
  return { ok: true };
}

export async function sendTestRealPush(): Promise<{
  ok: boolean;
  sent: number;
  message?: string;
  errors?: string[];
}> {
  return sendTestPush({ data: { deviceId: getDeviceId() } });
}

// Reactive status hook
const listeners = new Set<() => void>();
let statusSnapshot = 0;
const ignorePushError = () => undefined;

function notify() {
  statusSnapshot += 1;
  for (const l of listeners) l();
}
function subscribeStatus(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
function getSnap() {
  return statusSnapshot;
}
function getServerSnap() {
  return 0;
}

async function syncPushActiveState() {
  if (!pushSupported()) return;
  const sub = await getSubscription();
  const active = !!sub && Notification.permission === "granted";
  setPushActive(active);
  if (active) {
    try {
      rescheduleAll(getAllReminders());
    } catch {
      ignorePushError();
    }
  }
}

// Boot-time sync: as soon as this module loads in the browser, reflect the
// current push subscription state into the dedup gate so local timers don't
// double-fire alongside cloud-delivered pushes.
if (typeof window !== "undefined") {
  syncPushActiveState().catch(() => {
    /* ignore */
  });
}

export function usePushStatus() {
  // Force re-render via the listener signal
  const version = useSyncExternalStore(subscribeStatus, getSnap, getServerSnap);
  const [state, setState] = useState<{
    supported: boolean;
    permission: NotificationPermission | "unsupported";
    subscribed: boolean;
    ready: boolean;
  }>({ supported: false, permission: "unsupported", subscribed: false, ready: false });

  useEffect(() => {
    let alive = true;
    (async () => {
      const supported = pushSupported();
      const permission: NotificationPermission | "unsupported" = supported
        ? Notification.permission
        : "unsupported";
      const sub = supported ? await getSubscription() : null;
      const subscribed = !!sub && permission === "granted";
      setPushActive(subscribed);
      if (subscribed) {
        // Cloud will deliver; cancel any local foreground timers.
        try {
          rescheduleAll(getAllReminders());
        } catch {
          ignorePushError();
        }
      }
      if (alive) setState({ supported, permission, subscribed, ready: true });
    })();
    return () => {
      alive = false;
    };
  }, [version]);

  return state;
}
