import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Sparkles, Bell, ShoppingCart, ArrowRight, ChevronLeft,
  Car, Stethoscope, Plane, Wallet, Gift, Check, User, Camera, Zap, Home as HomeIcon,
  Share, Plus, MoreVertical,
} from "lucide-react";
import { hydrateOnboarding, markOnboarded } from "@/lib/onboarding-state";
import { capture } from "@/lib/analytics";
import { enablePush } from "@/lib/push";
import { setDisplayName, getDisplayName } from "@/lib/user-profile";
import { toast } from "sonner";

export const Route = createFileRoute("/onboarding")({
  component: Onboarding,
});

type Platform = "ios" | "android" | "other";

function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  // iOS Safari
  // @ts-expect-error legacy iOS
  if (window.navigator.standalone) return true;
  return window.matchMedia?.("(display-mode: standalone)").matches ?? false;
}

type BIPEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// Module-level capture so the event isn't lost if it fires before the install step mounts
let deferredPrompt: BIPEvent | null = null;
const promptListeners = new Set<(e: BIPEvent | null) => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BIPEvent;
    promptListeners.forEach((l) => l(deferredPrompt));
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    promptListeners.forEach((l) => l(null));
  });
}

function useInstallPrompt() {
  const [prompt, setPrompt] = useState<BIPEvent | null>(deferredPrompt);
  useEffect(() => {
    const l = (e: BIPEvent | null) => setPrompt(e);
    promptListeners.add(l);
    return () => { promptListeners.delete(l); };
  }, []);
  return prompt;
}

const BASE_STEPS = ["welcome", "quick", "snap", "indisp", "smart", "install", "name"] as const;
type StepKey = (typeof BASE_STEPS)[number];

function Onboarding() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(0);
  const [enabling, setEnabling] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [name, setName] = useState(() => getDisplayName());
  const [platform, setPlatform] = useState<Platform>("other");
  const [installed, setInstalled] = useState(false);

  const steps = useMemo<StepKey[]>(
    () => BASE_STEPS.filter((k) => !(k === "install" && installed)),
    [installed],
  );
  const TOTAL = steps.length;
  const currentKey = steps[step];

  const next = () => setStep((s) => Math.min(s + 1, TOTAL - 1));
  const back = () => setStep((s) => Math.max(s - 1, 0));

  useEffect(() => {
    if (typeof window === "undefined") return;
    setPlatform(detectPlatform());
    const standalone = isStandalone();
    setInstalled(standalone);
    let cancelled = false;
    hydrateOnboarding().then((done) => {
      if (cancelled) return;
      if (done) {
        navigate({ to: "/", replace: true });
        return;
      }
      // App già installata e aperta dalla Home: salta direttamente
      // all'ultima schermata "Manca solo una cosa" (nome + notifiche).
      if (standalone) {
        const filtered = BASE_STEPS.filter((k) => k !== "install");
        setStep(filtered.indexOf("name"));
      }
      setReady(true);
    });
    return () => { cancelled = true; };
  }, [navigate]);

  const finish = async () => {
    setDisplayName(name);
    capture("onboarding_completed", { push_enabled: pushEnabled, has_name: !!name.trim() });
    await markOnboarded();
    navigate({ to: "/", replace: true });
  };

  const goNext = () => {
    if (currentKey === "name") setDisplayName(name);
    next();
  };

  const handleEnablePush = async () => {
    setEnabling(true);
    try {
      const res = await enablePush();
      if (res.ok) {
        setPushEnabled(true);
        const who = name.trim();
        toast("Notifiche attive 🔔", {
          description: who
            ? `Ci pensiamo noi, ${who}. Ti avviseremo al momento giusto.`
            : "Riceverai i tuoi promemoria al momento giusto.",
        });
      } else {
        toast("Notifiche non attivate", { description: "Potrai riattivarle in Profilo quando vuoi." });
      }
    } finally {
      setEnabling(false);
    }
  };

  if (!ready) {
    return <div className="min-h-screen bg-background" />;
  }

  const isLast = step === TOTAL - 1;

  return (
    <div className="min-h-screen flex flex-col px-6 pt-6 pb-8 bg-background">
      <div className="flex items-center gap-4 mb-8">
        <button
          onClick={back}
          aria-label="Indietro"
          className={`size-10 -ml-2 grid place-items-center rounded-full tap-scale transition-opacity ${
            step === 0 ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
        >
          <ChevronLeft className="size-6" strokeWidth={2.2} />
        </button>
        <div className="flex-1 flex gap-1.5">
          {Array.from({ length: TOTAL }).map((_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full transition-all duration-500 ${
                i <= step ? "bg-primary" : "bg-border"
              }`}
            />
          ))}
        </div>
        <button
          onClick={finish}
          className={`text-xs font-semibold text-muted-foreground tap-scale ${
            isLast ? "opacity-0 pointer-events-none" : ""
          }`}
        >
          Salta
        </button>
      </div>

      <div key={step} className="flex-1 flex flex-col animate-slide-up">
        {currentKey === "welcome" && <StepWelcome />}
        {currentKey === "quick" && <StepQuick />}
        {currentKey === "snap" && <StepSnap />}
        {currentKey === "indisp" && <StepIndispensables />}
        {currentKey === "smart" && <StepSmartHome />}
        {currentKey === "install" && <StepInstallHome platform={platform} onContinue={goNext} />}
        {currentKey === "name" && (
          <StepNameAndPush
            name={name}
            setName={setName}
            enabling={enabling}
            enabled={pushEnabled}
            onEnable={handleEnablePush}
          />
        )}
      </div>

      {!(currentKey === "install" && platform === "android") && (
        <button
          onClick={isLast ? finish : goNext}
          className="mt-6 w-full bg-primary text-primary-foreground rounded-2xl py-4 font-semibold tap-scale shadow-float flex items-center justify-center gap-2"
        >
          {isLast ? (pushEnabled ? "Inizia ora" : "Più tardi") : "Continua"}
          <ArrowRight className="size-4" strokeWidth={2.4} />
        </button>
      )}
    </div>
  );
}

function StepWelcome() {
  const badges = ["Gratis", "Nessun abbonamento", "Ti avvisa al momento giusto"];
  return (
    <div className="flex-1 flex flex-col justify-center text-center">
      <img
        src="/brand-lockup.png"
        alt="MiRicordi"
        className="mx-auto w-44 max-w-[60%] h-auto animate-slide-up"
      />
      <h1 className="mt-8 text-[30px] font-bold tracking-tight leading-[1.1] text-balance animate-slide-up">
        Scatta una foto.<br />
        <span className="text-primary">Lei si ricorda tutto.</span>
      </h1>
      <p className="mt-4 text-[15px] text-muted-foreground leading-relaxed max-w-[22rem] mx-auto animate-slide-up">
        Trasforma foto in promemoria intelligenti per appuntamenti, documenti, spesa e scadenze.
      </p>
      <ul className="mt-7 flex flex-col gap-2 items-center animate-slide-up">
        {badges.map((b) => (
          <li
            key={b}
            className="inline-flex items-center gap-2 bg-primary-soft/70 text-foreground/90 rounded-full pl-2 pr-4 py-1.5 text-[13.5px] font-medium shadow-soft"
          >
            <span className="size-5 rounded-full bg-primary grid place-items-center shrink-0">
              <Check className="size-3 text-primary-foreground" strokeWidth={3} />
            </span>
            {b}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StepQuick() {
  return (
    <div className="flex-1 flex flex-col justify-center">
      <div className="text-center mb-6">
        <div className="mx-auto flex items-center justify-center gap-3">
          <div className="size-16 rounded-2xl bg-[hsl(255_55%_94%)] grid place-items-center shadow-soft">
            <Zap className="size-7 text-[hsl(258_70%_60%)]" strokeWidth={2} />
          </div>
          <div className="size-16 rounded-2xl bg-[hsl(145_50%_92%)] grid place-items-center shadow-soft">
            <ShoppingCart className="size-7 text-[hsl(150_55%_40%)]" strokeWidth={2} />
          </div>
        </div>
        <h1 className="mt-7 text-[26px] font-bold tracking-tight leading-tight text-balance">
          Veloce come un pensiero
        </h1>
        <p className="mt-3 text-[14px] text-muted-foreground leading-relaxed max-w-[20rem] mx-auto">
          Promemoria veloci e lista della spesa in pochi secondi, sempre a portata di mano.
        </p>
      </div>
    </div>
  );
}

function StepSnap() {
  return (
    <div className="flex-1 flex flex-col justify-center text-center">
      <div className="mx-auto size-24 rounded-3xl bg-[hsl(38_50%_94%)] grid place-items-center shadow-soft">
        <Camera className="size-10 text-[hsl(35_60%_40%)]" strokeWidth={2} />
      </div>
      <h1 className="mt-8 text-[26px] font-bold tracking-tight leading-tight text-balance">
        📸 Scatta e te lo ricordiamo
      </h1>
      <p className="mt-3 text-[14px] text-muted-foreground leading-relaxed max-w-[20rem] mx-auto">
        Una foto a una ricevuta, garanzia o ticket. Ce ne occupiamo noi: data, scadenza e il promemoria giusto.
      </p>
    </div>
  );
}

function StepIndispensables() {
  const items = [
    { icon: Car, label: "Auto", color: "text-cat-car", soft: "bg-cat-car-soft" },
    { icon: Stethoscope, label: "Salute", color: "text-cat-health", soft: "bg-cat-health-soft" },
    { icon: Plane, label: "Viaggi", color: "text-cat-travel", soft: "bg-cat-travel-soft" },
    { icon: Wallet, label: "Documenti & Scadenze", color: "text-cat-docs", soft: "bg-cat-docs-soft" },
    { icon: Gift, label: "Ricorrenze", color: "text-cat-events", soft: "bg-cat-events-soft" },
  ];

  return (
    <div className="flex-1 flex flex-col">
      <div className="text-center mb-6">
        <h1 className="text-[26px] font-bold tracking-tight leading-tight text-balance">
          🚗 💊 🎂 Sempre sotto controllo
        </h1>
        <p className="mt-3 text-[14px] text-muted-foreground leading-relaxed max-w-[20rem] mx-auto">
          Scadenze, salute, viaggi e ricorrenze: gli indispensabili sono già pronti per te.
        </p>
      </div>
      <ul className="space-y-2.5">
        {items.map(({ icon: Icon, label, color, soft }, i) => (
          <li
            key={label}
            className="flex items-center gap-3.5 bg-card rounded-2xl px-4 py-3 shadow-soft animate-slide-up"
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <div className={`size-11 rounded-2xl ${soft} grid place-items-center shrink-0`}>
              <Icon className={`size-5 ${color}`} strokeWidth={2.2} />
            </div>
            <div className={`flex-1 text-[15px] font-semibold ${color}`}>{label}</div>
            <Check className="size-5 text-primary" strokeWidth={2.6} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function StepSmartHome() {
  return (
    <div className="flex-1 flex flex-col justify-center text-center">
      <div className="relative mx-auto size-24 grid place-items-center">
        <span className="absolute inset-0 rounded-3xl bg-primary-soft" />
        <HomeIcon className="relative size-10 text-primary" strokeWidth={2} />
        <Sparkles className="absolute -top-1 -right-1 size-5 text-primary" strokeWidth={2.4} />
      </div>
      <h1 className="mt-8 text-[26px] font-bold tracking-tight leading-tight text-balance">
        ✨ Una Home che ti capisce
      </h1>
      <p className="mt-3 text-[14px] text-muted-foreground leading-relaxed max-w-[20rem] mx-auto">
        Suggerimenti gentili al momento giusto, basati su quello che hai salvato. Mai invadenti, sempre utili.
      </p>
    </div>
  );
}

function StepNameAndPush({
  name, setName, enabling, enabled, onEnable,
}: {
  name: string; setName: (n: string) => void;
  enabling: boolean; enabled: boolean; onEnable: () => void;
}) {
  const who = name.trim();
  return (
    <div className="flex-1 flex flex-col justify-center">
      <div className="text-center">
        <div className="relative mx-auto size-20 grid place-items-center">
          <span className="absolute inset-0 rounded-full bg-primary-soft animate-ping opacity-40" />
          <span className="absolute inset-2 rounded-full bg-primary-soft" />
          <Bell className="relative size-9 text-primary" strokeWidth={2} />
        </div>
        <h1 className="mt-6 text-[24px] font-bold tracking-tight leading-tight text-balance">
          {who ? `Piacere, ${who} 👋` : "Manca solo una cosa"}
        </h1>
        <p className="mt-2.5 text-[14px] text-muted-foreground leading-relaxed max-w-[20rem] mx-auto">
          Per ricordarti le cose al momento giusto, MiRicordi ha bisogno delle notifiche. Ti scriveremo solo quando serve davvero.
        </p>
      </div>

      <div className="mt-6 max-w-sm mx-auto w-full flex items-center gap-2 bg-card rounded-2xl px-4 py-3 shadow-soft border border-transparent focus-within:border-primary/40">
        <User className="size-5 text-muted-foreground shrink-0" strokeWidth={2} />
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Il tuo nome (opzionale)"
          autoComplete="given-name"
          maxLength={32}
          className="flex-1 bg-transparent text-[15px] font-medium focus:outline-none placeholder:text-muted-foreground/70"
        />
      </div>

      <button
        onClick={onEnable}
        disabled={enabling || enabled}
        className={`mt-4 mx-auto rounded-2xl px-6 py-3 text-[15px] font-semibold tap-scale shadow-soft transition-colors ${
          enabled
            ? "bg-primary-soft text-primary"
            : "bg-card text-foreground hover:bg-muted"
        } disabled:opacity-70`}
      >
        {enabled ? "Notifiche attive ✓" : enabling ? "Attivazione…" : "Attiva notifiche"}
      </button>

      <div className="mt-3 flex items-center justify-center gap-2 text-[12px] text-muted-foreground">
        Puoi cambiare idea quando vuoi.
      </div>
    </div>
  );
}

function StepInstallHome({
  platform,
  onContinue,
}: {
  platform: Platform;
  onContinue: () => void;
}) {
  const isAndroid = platform === "android";
  const installPrompt = useInstallPrompt();
  const canNativeInstall = isAndroid && !!installPrompt;
  const [installing, setInstalling] = useState(false);
  const [celebrate, setCelebrate] = useState(false);

  useEffect(() => {
    capture("home_install_screen_viewed", { platform, can_native_install: canNativeInstall });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  const handleNativeInstall = async () => {
    if (!installPrompt || installing) return;
    setInstalling(true);
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try { navigator.vibrate?.([10, 40, 14]); } catch { /* ignore */ }
        }
        setCelebrate(true);
      }
    } catch { /* ignore */ }
    finally {
      setInstalling(false);
    }
  };

  if (celebrate) return <StepInstallSuccess onContinue={onContinue} variant="android" />;

  // Android con prompt nativo: layout dedicato con bottone "Installa".
  if (canNativeInstall) {
    return (
      <div className="flex-1 flex flex-col">
        <div className="text-center px-1">
          <h1 className="text-[22px] font-bold tracking-tight leading-tight text-balance">
            Installa MiRicordi 📲
          </h1>
          <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed max-w-[20rem] mx-auto">
            Usala come una vera app: accesso immediato, notifiche affidabili, esperienza più veloce.
          </p>
        </div>

        <div className="mt-4 flex justify-center">
          <div className="relative">
            <div className="w-[124px] h-[188px] rounded-[28px] bg-gradient-to-br from-primary/15 via-primary/5 to-primary/15 p-[4px] shadow-[0_18px_40px_-12px_hsl(var(--primary)/0.45),0_6px_14px_-6px_rgb(0_0_0/0.12)] animate-slide-up">
              <div className="w-full h-full rounded-[24px] bg-card grid place-items-center relative overflow-hidden">
                <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-12 h-3 rounded-full bg-foreground/80" />
                <div className="flex flex-col items-center gap-1.5 mt-2">
                  <div className="size-12 rounded-[14px] bg-primary grid place-items-center shadow-soft">
                    <Check className="size-6 text-primary-foreground" strokeWidth={3} />
                  </div>
                  <span className="text-[9px] font-semibold text-foreground/80">MiRicordi</span>
                </div>
              </div>
            </div>
            <div className="absolute -top-1.5 -right-1.5 size-6 rounded-full bg-primary grid place-items-center shadow-float animate-fade-in">
              <Plus className="size-3.5 text-primary-foreground" strokeWidth={3} />
            </div>
          </div>
        </div>

        <div className="mt-auto pt-6 flex flex-col items-center gap-3">
          <button
            onClick={handleNativeInstall}
            disabled={installing}
            className="w-full bg-primary text-primary-foreground rounded-2xl py-4 font-semibold tap-scale shadow-float flex items-center justify-center gap-2 disabled:opacity-70"
          >
            {installing ? "Installazione…" : "Installa MiRicordi"}
            <ArrowRight className="size-4" strokeWidth={2.4} />
          </button>
          <button
            onClick={onContinue}
            className="text-[12px] text-muted-foreground/70 hover:text-muted-foreground tap-scale underline-offset-2 hover:underline"
          >
            Continua senza installare
          </button>
        </div>
      </div>
    );
  }

  // Fallback (iOS Safari, Android senza prompt nativo, altro): mini tutorial
  // dinamico per piattaforma. Niente termini tecnici. Nessun blocco: l'utente
  // prosegue con il bottone "Continua" globale in fondo alla pagina.
  return (
    <div className="flex-1 flex flex-col justify-center">
      <div className="text-center">
        <div className="relative mx-auto size-20 grid place-items-center">
          <span className="absolute inset-0 rounded-full bg-primary-soft animate-ping opacity-40" />
          <span className="absolute inset-2 rounded-full bg-primary-soft" />
          <Bell className="relative size-9 text-primary" strokeWidth={2} />
        </div>
        <h1 className="mt-6 text-[24px] font-bold tracking-tight leading-tight text-balance">
          Attiva i promemoria
        </h1>
        <p className="mt-2.5 text-[14px] text-muted-foreground leading-relaxed max-w-[22rem] mx-auto">
          Per ricevere i promemoria anche a schermo spento, aggiungi MiRicordi alla Home.
        </p>
        <p className="mt-1.5 text-[12.5px] text-muted-foreground/80 leading-relaxed max-w-[22rem] mx-auto">
          Richiede meno di 10 secondi e lo fai una sola volta.
        </p>
      </div>

      <ol className="mt-7 max-w-sm mx-auto w-full space-y-2.5">
        <li className="flex items-center gap-3 bg-card rounded-2xl px-4 py-3.5 shadow-soft animate-slide-up">
          <div className="size-8 rounded-full bg-primary/10 grid place-items-center shrink-0 text-[13px] font-semibold text-primary">
            1
          </div>
          {isAndroid ? (
            <>
              <MoreVertical className="size-5 text-primary shrink-0" strokeWidth={2.2} />
              <div className="text-[14px] font-medium leading-snug">
                Tocca <span className="font-semibold">⋮</span> nel browser
              </div>
            </>
          ) : (
            <>
              <Share className="size-5 text-primary shrink-0" strokeWidth={2.2} />
              <div className="text-[14px] font-medium leading-snug">
                Tocca <span className="font-semibold">Condividi</span> su Safari
              </div>
            </>
          )}
        </li>
        <li
          className="flex items-center gap-3 bg-card rounded-2xl px-4 py-3.5 shadow-soft animate-slide-up"
          style={{ animationDelay: "80ms" }}
        >
          <div className="size-8 rounded-full bg-primary/10 grid place-items-center shrink-0 text-[13px] font-semibold text-primary">
            2
          </div>
          <Plus className="size-5 text-primary shrink-0" strokeWidth={2.4} />
          <div className="text-[14px] font-medium leading-snug">
            Premi{" "}
            <span className="font-semibold">
              {isAndroid ? "“Aggiungi a schermata Home”" : "“Aggiungi a Home”"}
            </span>
          </div>
        </li>
      </ol>
    </div>
  );
}


function StepInstallSuccess({ onContinue, variant = "ios" }: { onContinue: () => void; variant?: "ios" | "android" }) {
  return (
    <div className="flex-1 flex flex-col animate-fade-in">
      <div className="flex-1 flex flex-col items-center justify-center text-center px-2">
        {/* Glow + check */}
        <div className="relative size-28 grid place-items-center">
          <span className="absolute inset-0 rounded-full bg-primary/25 blur-2xl animate-pulse" />
          <span
            className="absolute inset-2 rounded-full bg-primary-soft animate-scale-in"
            style={{ animationDuration: "420ms" }}
          />
          <span
            className="absolute inset-5 rounded-full bg-primary shadow-[0_10px_30px_-8px_hsl(var(--primary)/0.55)] animate-scale-in"
            style={{ animationDelay: "120ms", animationFillMode: "both" }}
          />
          <Check
            className="relative size-10 text-primary-foreground animate-scale-in"
            strokeWidth={3}
            style={{ animationDelay: "240ms", animationFillMode: "both" }}
          />
        </div>

        <h1 className="mt-7 text-[26px] font-bold tracking-tight leading-tight text-balance animate-slide-up">
          Perfetto! 🎉
        </h1>
        <p
          className="mt-2.5 text-[14px] text-muted-foreground leading-relaxed max-w-[20rem] animate-slide-up"
          style={{ animationDelay: "80ms", animationFillMode: "both" }}
        >
          {variant === "android" ? "Ora MiRicordi è installata sul tuo telefono." : "Ora MiRicordi è pronta sulla tua Home."}
        </p>

        {/* Mini Home preview */}
        <div
          className="mt-7 relative animate-slide-up"
          style={{ animationDelay: "160ms", animationFillMode: "both" }}
        >
          <div className="w-[132px] h-[78px] rounded-[22px] bg-gradient-to-br from-primary/10 via-background to-primary/10 shadow-[0_18px_40px_-14px_hsl(var(--primary)/0.5)] grid place-items-center relative overflow-hidden">
            <span className="absolute inset-0 rounded-[22px] ring-1 ring-primary/15" />
            <div className="flex flex-col items-center gap-1">
              <div className="size-11 rounded-[13px] bg-primary grid place-items-center shadow-soft">
                <Check className="size-5 text-primary-foreground" strokeWidth={3} />
              </div>
              <span className="text-[9px] font-semibold text-foreground/80">MiRicordi</span>
            </div>
          </div>
        </div>

        <p
          className="mt-5 text-[12px] text-muted-foreground animate-fade-in"
          style={{ animationDelay: "260ms", animationFillMode: "both" }}
        >
          Aprila come una vera app 📲
        </p>
      </div>

      <button
        onClick={onContinue}
        className="mt-6 w-full bg-primary text-primary-foreground rounded-2xl py-4 font-semibold tap-scale shadow-float flex items-center justify-center gap-2 animate-slide-up"
        style={{ animationDelay: "320ms", animationFillMode: "both" }}
      >
        Iniziamo
        <ArrowRight className="size-4" strokeWidth={2.4} />
      </button>
    </div>
  );
}
