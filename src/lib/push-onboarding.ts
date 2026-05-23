// Helpers per il micro-onboarding delle notifiche reali.
// Niente termini tecnici: "notifiche reali", "promemoria sempre attivi".

const BANNER_DISMISSED_KEY = "miricordi.push-banner-dismissed";
const FIRST_REMINDER_PROMPTED_KEY = "miricordi.push-first-reminder-prompted";

export function isBannerDismissed(): boolean {
  try { return localStorage.getItem(BANNER_DISMISSED_KEY) === "1"; } catch { return false; }
}

export function dismissBanner() {
  try { localStorage.setItem(BANNER_DISMISSED_KEY, "1"); } catch { /* ignore */ }
}

export function resetBannerDismissed() {
  try { localStorage.removeItem(BANNER_DISMISSED_KEY); } catch { /* ignore */ }
}

export function wasFirstReminderPrompted(): boolean {
  try { return localStorage.getItem(FIRST_REMINDER_PROMPTED_KEY) === "1"; } catch { return false; }
}

export function markFirstReminderPrompted() {
  try { localStorage.setItem(FIRST_REMINDER_PROMPTED_KEY, "1"); } catch { /* ignore */ }
}

export function isStandalonePWA(): boolean {
  if (typeof window === "undefined") return false;
  const mq = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  const ios = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return mq || ios;
}
