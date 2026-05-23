import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bell, X, Share, Plus } from "lucide-react";
import { usePushStatus, pushSupported } from "@/lib/push";
import { isBannerDismissed, dismissBanner, isStandalonePWA } from "@/lib/push-onboarding";

function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
}

export function PushOnboardingBanner() {
  const navigate = useNavigate();
  const status = usePushStatus();
  const [hidden, setHidden] = useState(true);
  const [standalone, setStandalone] = useState(true);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setHidden(isBannerDismissed());
    setStandalone(isStandalonePWA());
    setIos(isIOS());
  }, []);

  if (hidden || !status.ready) return null;
  if (!pushSupported() && standalone) return null;
  if (status.subscribed) return null;

  const onDismiss = () => {
    dismissBanner();
    setHidden(true);
  };

  // iPhone Safari, app non aggiunta alla Home → card guidata, semplice e umana.
  if (ios && !standalone) {
    return (
      <div className="px-5 pt-1 pb-2 animate-fade-in">
        <div className="relative bg-card border border-border/60 rounded-2xl p-4 pr-3 shadow-soft">
          <button
            onClick={onDismiss}
            aria-label="Chiudi"
            className="absolute top-2.5 right-2.5 size-7 rounded-full grid place-items-center text-muted-foreground tap-scale"
          >
            <X className="size-4" />
          </button>
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-primary-soft grid place-items-center shrink-0">
              <Bell className="size-5 text-primary" strokeWidth={2.2} />
            </div>
            <div className="text-[15px] font-semibold leading-tight pr-6">
              Attiva i promemoria
            </div>
          </div>
          <p className="mt-2 text-[13px] text-muted-foreground leading-snug">
            Per ricevere i promemoria anche a schermo spento, aggiungi MiRicordi alla Home.
          </p>

          <ol className="mt-3 space-y-2">
            <li className="flex items-center gap-3 bg-muted/50 rounded-xl px-3 py-2.5">
              <div className="size-7 rounded-full bg-primary/10 grid place-items-center shrink-0 text-[12px] font-semibold text-primary">
                1
              </div>
              <Share className="size-5 text-primary shrink-0" strokeWidth={2.2} />
              <div className="text-[13px] font-medium leading-tight">
                Tocca <span className="font-semibold">Condividi</span> su Safari
              </div>
            </li>
            <li className="flex items-center gap-3 bg-muted/50 rounded-xl px-3 py-2.5">
              <div className="size-7 rounded-full bg-primary/10 grid place-items-center shrink-0 text-[12px] font-semibold text-primary">
                2
              </div>
              <Plus className="size-5 text-primary shrink-0" strokeWidth={2.4} />
              <div className="text-[13px] font-medium leading-tight">
                Premi <span className="font-semibold">“Aggiungi a Home”</span>
              </div>
            </li>
          </ol>

          <button
            onClick={onDismiss}
            className="mt-3 w-full bg-primary text-primary-foreground text-[13px] font-semibold py-2.5 rounded-xl tap-scale"
          >
            Ho capito
          </button>
        </div>
      </div>
    );
  }

  // Altri casi (Android/Chrome, già installata ma permesso non concesso): card breve.
  return (
    <div className="px-5 pt-1 pb-2 animate-fade-in">
      <div className="relative bg-primary-soft rounded-2xl p-4 pr-3 flex items-center gap-3 shadow-soft">
        <div className="size-10 rounded-full bg-card grid place-items-center shrink-0">
          <Bell className="size-5 text-primary" strokeWidth={2.2} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-semibold leading-tight">Attiva i promemoria</div>
          <div className="text-[12px] text-muted-foreground leading-snug mt-0.5">
            Ricevi i tuoi promemoria al momento giusto, anche ad app chiusa.
          </div>
          <button
            onClick={() => navigate({ to: "/profilo" })}
            className="mt-2.5 inline-flex items-center bg-primary text-primary-foreground text-[12px] font-semibold px-3 py-1.5 rounded-full tap-scale"
          >
            Attiva ora
          </button>
        </div>
        <button
          onClick={onDismiss}
          aria-label="Chiudi"
          className="size-7 rounded-full grid place-items-center text-muted-foreground tap-scale shrink-0 self-start"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
