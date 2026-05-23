// Stable per-device identifier stored in localStorage.
// Used to bind push subscriptions and cloud-synced reminders to a device,
// since the app currently has no user authentication.

const KEY = "miricordi.device_id.v1";

export function getDeviceId(): string {
  if (typeof window === "undefined") return "ssr";
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = (crypto.randomUUID?.() ?? `dev_${Date.now()}_${Math.random().toString(36).slice(2)}`);
    localStorage.setItem(KEY, id);
  }
  return id;
}
