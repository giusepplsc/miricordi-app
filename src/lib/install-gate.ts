// Gate che blocca la creazione del PRIMO promemoria reale finché
// MiRicordi non risulta installata/aperta dalla Home (standalone).
//
// L'onboarding rimane completamente libero: nessun blocco iniziale.
// Il controllo definitivo scatta solo quando l'utente prova a creare
// il primo promemoria.

const PASSED_KEY = "miricordi.install_gate.passed.v1";
const PENDING_KEY = "miricordi.install_gate.pending.v1";
const OPEN_EVENT = "miricordi:install-gate-open";

export type Platform = "ios" | "android" | "other";

export function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

export function isStandaloneInstalled(): boolean {
  if (typeof window === "undefined") return false;
  const ios = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const mq = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  return ios || mq;
}

function isMobile(): boolean {
  return detectPlatform() !== "other";
}

export function hasPassedInstallGate(): boolean {
  if (typeof window === "undefined") return true;
  // Su desktop non blocchiamo: l'esperienza promemoria/push qui è diversa.
  if (!isMobile()) return true;
  try {
    if (localStorage.getItem(PASSED_KEY) === "1") return true;
  } catch {
    /* ignore */
  }
  if (isStandaloneInstalled()) {
    markInstallGatePassed();
    return true;
  }
  return false;
}

export function markInstallGatePassed() {
  try {
    localStorage.setItem(PASSED_KEY, "1");
  } catch {
    /* ignore */
  }
}

export type PendingReminder = {
  args: Record<string, unknown>;
  options: Record<string, unknown>;
};

export function setPendingReminder(p: PendingReminder | null) {
  try {
    if (p) localStorage.setItem(PENDING_KEY, JSON.stringify(p));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* ignore */
  }
}

export function getPendingReminder(): PendingReminder | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as PendingReminder) : null;
  } catch {
    return null;
  }
}

export function openInstallGate() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

export function onInstallGateOpen(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener(OPEN_EVENT, handler);
  return () => window.removeEventListener(OPEN_EVENT, handler);
}
