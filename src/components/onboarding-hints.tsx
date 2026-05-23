// Suggerimenti "educativi" mostrati in Home per i nuovi utenti.
// Compaiono solo se l'utente ha meno di 2 promemoria attivi; si nascondono
// del tutto a partire da 3. Ogni hint scompare quando l'utente lo "usa"
// (crea il tipo di promemoria collegato) o lo chiude manualmente.

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Car, Package, Shield, Wallet, X, ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useReminders, type StoredReminder } from "@/lib/reminders-store";

type HintId = "auto" | "pacco" | "garanzia" | "documenti";

type Hint = {
  id: HintId;
  emoji: string;
  text: string;
  icon: LucideIcon;
  color: string;
  soft: string;
  onTap: (nav: ReturnType<typeof useNavigate>) => void;
  /** Heuristic per capire se l'utente ha già creato un reminder di questo tipo. */
  matches: (reminders: StoredReminder[]) => boolean;
};

const HINTS: Hint[] = [
  {
    id: "auto",
    emoji: "🚗",
    text: "Hai già segnato bollo o revisione auto?",
    icon: Car,
    color: "text-cat-car",
    soft: "bg-cat-car-soft",
    onTap: (nav) => nav({ to: "/auto" }),
    matches: (rs) => rs.some((r) => r.category === "auto"),
  },
  {
    id: "pacco",
    emoji: "📦",
    text: "Aspetti un pacco o un ritiro importante?",
    icon: Package,
    color: "text-cat-home",
    soft: "bg-cat-home-soft",
    onTap: (nav) => nav({ to: "/casa" }),
    matches: (rs) => rs.some((r) => /ritir|conseg|pacco/i.test(r.title)),
  },
  {
    id: "garanzia",
    emoji: "🛡️",
    text: "Hai salvato una garanzia che non vuoi dimenticare?",
    icon: Shield,
    color: "text-cat-docs",
    soft: "bg-cat-docs-soft",
    onTap: (nav) => nav({ to: "/scatta" }),
    matches: (rs) => rs.some((r) => /garanzi/i.test(r.title)),
  },
  {
    id: "documenti",
    emoji: "💳",
    text: "Hai controllato se qualche documento sta per scadere?",
    icon: Wallet,
    color: "text-cat-docs",
    soft: "bg-cat-docs-soft",
    onTap: (nav) => nav({ to: "/documenti" }),
    matches: (rs) => rs.some((r) => r.category === "documenti"),
  },
];

const STORAGE_KEY = "miricordi.onboarding-hints.v1";

type HintsState = {
  /** id degli hint che l'utente ha tappato (considerati "usati"). */
  tapped: HintId[];
  /** conteggio dismiss per hint: stop definitivo a ≥2. */
  dismissCounts: Partial<Record<HintId, number>>;
};

const DISMISS_LIMIT = 2;

function readState(): HintsState {
  if (typeof window === "undefined") return { tapped: [], dismissCounts: {} };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { tapped: [], dismissCounts: {} };
    const parsed = JSON.parse(raw) as Partial<HintsState> & { dismissed?: HintId[] };
    // Migrazione dal vecchio formato { dismissed: HintId[] } (1 dismiss = stop):
    // i vecchi dismissed valgono come DISMISS_LIMIT (stop definitivo).
    const dismissCounts: Partial<Record<HintId, number>> = {
      ...(parsed.dismissCounts ?? {}),
    };
    if (Array.isArray(parsed.dismissed)) {
      for (const id of parsed.dismissed) dismissCounts[id] = DISMISS_LIMIT;
    }
    return {
      tapped: Array.isArray(parsed.tapped) ? (parsed.tapped as HintId[]) : [],
      dismissCounts,
    };
  } catch {
    return { tapped: [], dismissCounts: {} };
  }
}

function writeState(s: HintsState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function OnboardingHints({ activeRemindersCount }: { activeRemindersCount: number }) {
  const navigate = useNavigate();
  const reminders = useReminders();
  const [state, setState] = useState<HintsState>(() => ({ tapped: [], dismissCounts: {} }));
  const [hydrated, setHydrated] = useState(false);

  // Hydration sicura: leggiamo localStorage solo dopo mount per evitare mismatch SSR.
  useEffect(() => {
    setState(readState());
    setHydrated(true);
  }, []);

  const visible = useMemo(() => {
    if (!hydrated) return [];
    // Mostriamo solo a utenti con 0 o 1 promemoria attivi.
    if (activeRemindersCount >= 2) return [];
    return HINTS.filter((h) => {
      if ((state.dismissCounts[h.id] ?? 0) >= DISMISS_LIMIT) return false;
      // L'hint sparisce solo se l'utente ha davvero creato quel tipo di reminder.
      if (h.matches(reminders)) return false;
      return true;
    });
  }, [hydrated, activeRemindersCount, reminders, state]);

  if (!hydrated || visible.length === 0) return null;

  const handleTap = (h: Hint) => {
    // Tap = solo navigazione. Niente memoria persistente:
    // l'hint scompare solo quando il reminder corrispondente esiste davvero.
    h.onTap(navigate);
  };


  const handleDismiss = (h: Hint) => {
    const next: HintsState = {
      ...state,
      dismissCounts: {
        ...state.dismissCounts,
        [h.id]: (state.dismissCounts[h.id] ?? 0) + 1,
      },
    };
    setState(next);
    writeState(next);
  };

  return <RotatingHint hints={visible} onTap={handleTap} onDismiss={handleDismiss} />;
}

function RotatingHint({
  hints,
  onTap,
  onDismiss,
}: {
  hints: Hint[];
  onTap: (h: Hint) => void;
  onDismiss: (h: Hint) => void;
}) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"in" | "out">("in");

  // Reset se la lista di hint visibili cambia (es. uno viene chiuso).
  useEffect(() => {
    setIndex((i) => (i >= hints.length ? 0 : i));
  }, [hints.length]);

  // Auto-rotate ogni ~6.5s con piccolo fade-out di transizione.
  useEffect(() => {
    if (hints.length <= 1) return;
    const ROTATE_MS = 6500;
    const FADE_MS = 280;
    const t = window.setTimeout(() => {
      setPhase("out");
      window.setTimeout(() => {
        setIndex((i) => (i + 1) % hints.length);
        setPhase("in");
      }, FADE_MS);
    }, ROTATE_MS);
    return () => window.clearTimeout(t);
  }, [index, hints.length]);

  if (hints.length === 0) return null;
  const h = hints[Math.min(index, hints.length - 1)];
  const Icon = h.icon;

  return (
    <section className="px-5 mt-5">
      <div className="flex items-baseline justify-between mb-2.5 ml-1">
        <h2 className="text-[13px] font-semibold text-muted-foreground tracking-tight">
          Per iniziare
        </h2>
        {hints.length > 1 && (
          <div className="flex items-center gap-1 mr-1">
            {hints.map((_, i) => (
              <span
                key={i}
                className={`block size-1.5 rounded-full transition-colors duration-300 ${
                  i === index ? "bg-foreground/40" : "bg-foreground/12"
                }`}
              />
            ))}
          </div>
        )}
      </div>
      <div
        key={h.id}
        className="relative flex items-stretch transition-all duration-300 ease-out"
        style={{
          opacity: phase === "in" ? 1 : 0,
          transform: phase === "in" ? "translateY(0)" : "translateY(-4px)",
        }}
      >
        <button
          type="button"
          onClick={() => onTap(h)}
          className="flex-1 flex items-center gap-3 bg-card rounded-2xl pl-3 pr-2.5 py-2.5 text-left shadow-[0_3px_14px_-6px_rgb(0_0_0_/_0.10),0_1px_2px_-1px_rgb(0_0_0_/_0.04)] tap-scale"
        >
          <div className={`size-10 rounded-full ${h.soft} grid place-items-center shrink-0`}>
            <Icon className={`size-[18px] ${h.color}`} strokeWidth={2.2} />
          </div>
          <span className="flex-1 min-w-0 text-[13.5px] leading-snug text-foreground/90 pr-1">
            {h.text}
          </span>
          <ChevronRight className="size-4 text-muted-foreground shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => onDismiss(h)}
          aria-label="Chiudi suggerimento"
          className="absolute -top-1.5 -right-1.5 size-5 rounded-full bg-card shadow-soft grid place-items-center text-muted-foreground tap-scale"
        >
          <X className="size-3" strokeWidth={2.4} />
        </button>
      </div>
    </section>
  );
}

