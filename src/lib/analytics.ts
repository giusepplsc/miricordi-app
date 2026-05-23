// PostHog analytics wrapper for MiRicordi.
// EU Cloud, session replay enabled, device-id used as distinct_id.
import posthog from "posthog-js";
import { getDeviceId } from "./device-id";

const POSTHOG_KEY = "phc_C7uUBTcEyT2qRjtVbMwXxAECCRFRam8k9J5AybYcyKD9";
const POSTHOG_HOST = "https://eu.i.posthog.com";

let initialized = false;

export function initAnalytics() {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    ui_host: "https://eu.posthog.com",
    person_profiles: "always",
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: true,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: "[data-private]",
    },
    disable_session_recording: false,
    loaded: (ph) => {
      try {
        ph.identify(getDeviceId(), {
          standalone: isStandalone(),
          platform: navigator.platform,
          user_agent: navigator.userAgent,
        });
      } catch {
        /* ignore */
      }
    },
  });

  // Apertura app
  capture("app_opened", {
    standalone: isStandalone(),
    referrer: document.referrer || null,
  });

  // PWA install (browser-fired)
  window.addEventListener("appinstalled", () => {
    capture("pwa_installed", { source: "appinstalled_event" });
    deferredInstallPrompt = null;
  });

  // Android Chrome: cattura il prompt di installazione per attivarlo on-demand
  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    capture("pwa_install_available", { platform: navigator.platform });
  });

  // Se l'app viene aperta già in standalone per la prima volta, registriamolo.
  if (isStandalone()) {
    try {
      const KEY = "miricordi.pwa_installed_tracked.v1";
      if (!localStorage.getItem(KEY)) {
        capture("pwa_installed", { source: "standalone_detected" });
        localStorage.setItem(KEY, "1");
      }
    } catch {
      /* ignore */
    }
    // Evento dedicato: una sola volta per dispositivo
    captureOnce("opened_in_standalone", { platform: navigator.platform });
  }
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // iOS
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function capture(event: string, properties?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  try {
    posthog.capture(event, properties);
  } catch {
    /* ignore */
  }
}

/** Invia un evento una sola volta per dispositivo (idempotente via localStorage). */
export function captureOnce(event: string, properties?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  const key = `miricordi.evt_once.${event}.v1`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch {
    /* se localStorage non disponibile, lascia passare l'evento */
  }
  capture(event, properties);
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;

export function canPromptInstall(): boolean {
  return deferredInstallPrompt !== null;
}

export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferredInstallPrompt) return "unavailable";
  try {
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    capture("pwa_install_prompt_result", { outcome: choice.outcome });
    deferredInstallPrompt = null;
    return choice.outcome;
  } catch {
    return "unavailable";
  }
}

export { posthog };
