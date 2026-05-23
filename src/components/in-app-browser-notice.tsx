import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";

const DISMISS_KEY = "miricordi.inapp_browser_notice.v1";

function isStandalonePWA(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectInAppBrowser(): string | null {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent || "";
  // Instagram
  if (/Instagram/i.test(ua)) return "Instagram";
  // Facebook (FBAN/FBAV/FB_IAB)
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "Facebook";
  // Messenger
  if (/Messenger|MessengerLiteForiOS/i.test(ua)) return "Messenger";
  // TikTok (musical_ly, Bytedance, TikTok)
  if (/TikTok|musical_ly|BytedanceWebview|ByteLocale/i.test(ua)) return "TikTok";
  // LinkedIn
  if (/LinkedInApp/i.test(ua)) return "LinkedIn";
  // X / Twitter
  if (/Twitter/i.test(ua)) return "X";
  // Snapchat
  if (/Snapchat/i.test(ua)) return "Snapchat";
  return null;
}

export function InAppBrowserNotice() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (localStorage.getItem(DISMISS_KEY)) return;
    } catch {
      /* ignore */
    }
    if (isStandalonePWA()) return;
    // Non mostrare popup sopra l'onboarding: l'utente deve vedere il valore
    // dell'app prima di qualunque avviso.
    if (window.location.pathname.startsWith("/onboarding")) return;
    if (!detectInAppBrowser()) return;
    // small delay so it doesn't fight with first paint
    const t = window.setTimeout(() => setOpen(true), 400);
    return () => window.clearTimeout(t);
  }, []);

  const close = () => {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center px-5 pb-6 sm:pb-0 animate-fade-in"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 1.5rem)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="inapp-title"
    >
      <button
        aria-label="Chiudi"
        onClick={close}
        className="absolute inset-0 bg-black/40 backdrop-blur-md"
      />
      <div className="relative w-full max-w-sm bg-card rounded-3xl p-6 pt-7 shadow-2xl border border-border/40 animate-scale-in">
        <button
          onClick={close}
          aria-label="Chiudi"
          className="absolute top-3 right-3 size-8 rounded-full grid place-items-center text-muted-foreground tap-scale"
        >
          <X className="size-4" />
        </button>

        <div className="size-12 rounded-2xl bg-primary-soft grid place-items-center mb-4">
          <Sparkles className="size-6 text-primary" strokeWidth={2.2} />
        </div>

        <h2
          id="inapp-title"
          className="text-[18px] font-semibold leading-tight tracking-tight"
        >
          Per usare MiRicordi al meglio
        </h2>

        <p className="mt-2 text-[14px] text-muted-foreground leading-relaxed">
          Apri Google e cerca:
        </p>
        <div className="mt-2 inline-flex items-center gap-1.5 bg-primary-soft text-primary font-semibold text-[14px] px-3 py-1.5 rounded-full">
          MiRicordi.com <span aria-hidden>📲</span>
        </div>
        <p className="mt-3 text-[13px] text-muted-foreground leading-relaxed">
          Le notifiche e l'aggiunta alla Home funzionano meglio così.
        </p>

        <button
          onClick={close}
          className="mt-5 w-full bg-primary text-primary-foreground text-[15px] font-semibold py-3 rounded-2xl tap-scale shadow-soft"
        >
          Continua
        </button>
      </div>
    </div>
  );
}
