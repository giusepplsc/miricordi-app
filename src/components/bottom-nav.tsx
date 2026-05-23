import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Home,
  Calendar,
  User,
  Plus,
  Users,
  Zap,
  Sparkles,
  ShoppingBasket,
  ChevronRight,
  X,
  Camera,
} from "lucide-react";
import { useReminders } from "@/lib/reminders-store";
import { getCalendarSelection, stagePrefillDate } from "@/lib/calendar-selection";

// ── FAB hint: micro onboarding leggero ────────────────────────────
const HINT_OPENS_KEY = "fab-hint:opens";
const HINT_DISMISSED_KEY = "fab-hint:dismissed";
const HINT_SHOW_AT = [1, 3, 5];

function useFabHint(reminderCount: number, eligible: boolean) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!eligible) return;
    if (reminderCount > 1) return;
    if (localStorage.getItem(HINT_DISMISSED_KEY) === "1") return;

    const prev = Number(localStorage.getItem(HINT_OPENS_KEY) || "0");
    const next = prev + 1;
    localStorage.setItem(HINT_OPENS_KEY, String(next));

    if (HINT_SHOW_AT.includes(next)) {
      const t = window.setTimeout(() => setVisible(true), 600);
      return () => window.clearTimeout(t);
    }
    if (next > HINT_SHOW_AT[HINT_SHOW_AT.length - 1]) {
      localStorage.setItem(HINT_DISMISSED_KEY, "1");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-dismiss definitivo quando l'utente ha creato almeno 2 reminder
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (reminderCount >= 2) {
      localStorage.setItem(HINT_DISMISSED_KEY, "1");
      setVisible(false);
    }
  }, [reminderCount]);

  const dismiss = (permanent = false) => {
    setVisible(false);
    if (permanent && typeof window !== "undefined") {
      localStorage.setItem(HINT_DISMISSED_KEY, "1");
    }
  };

  return { visible, dismiss };
}
import { Drawer, DrawerContent, DrawerOverlay, DrawerPortal } from "@/components/ui/drawer";
import quickNoteImg from "@/assets/quick-note-3d.png";
import essentialsImg from "@/assets/essentials-3d.png";
import shoppingImg from "@/assets/shopping-3d.png";
import snapImg from "@/assets/snap-3d.png";

// Preload create-sheet illustrations once, so the drawer never "pops" them in.
let CREATE_ASSETS_PRELOADED = false;
function preloadCreateAssets() {
  if (CREATE_ASSETS_PRELOADED || typeof window === "undefined") return;
  CREATE_ASSETS_PRELOADED = true;
  [quickNoteImg, snapImg, essentialsImg, shoppingImg].forEach((src) => {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
  });
}

const items = [
  { to: "/", label: "Home", icon: Home },
  { to: "/calendario", label: "Calendario", icon: Calendar },
  { to: "/profilo", label: "Profilo", icon: User },
] as const;

type CreateCard = {
  key: string;
  title: string;
  desc: string;
  icon: typeof Zap;
  iconColor: string;
  bg: string;
  image: string;
  to: "/personalizzato" | "/nuovo" | "/spesa" | "/scatta";
};

const CARDS: CreateCard[] = [
  {
    key: "quick",
    title: "Promemoria rapido",
    desc: "Scrivi velocemente e ti ricorderemo noi.",
    icon: Zap,
    iconColor: "text-[hsl(258_22%_56%)]",
    bg: "bg-[hsl(260_16%_96%)]",
    image: quickNoteImg,
    to: "/personalizzato",
  },
  {
    key: "snap",
    title: "Scatta e te lo ricordiamo",
    desc: "Una foto: ricevuta, garanzia o ticket. Ce ne occupiamo noi.",
    icon: Camera,
    iconColor: "text-[hsl(28_22%_52%)]",
    bg: "bg-[hsl(34_22%_96%)]",
    image: snapImg,
    to: "/scatta",
  },
  {
    key: "essentials",
    title: "Gli indispensabili",
    desc: "Documenti, salute, auto e ricorrenze sempre sotto controllo.",
    icon: Sparkles,
    iconColor: "text-[hsl(38_26%_50%)]",
    bg: "bg-[hsl(40_24%_96%)]",
    image: essentialsImg,
    to: "/nuovo",
  },
  {
    key: "shopping",
    title: "Lista della spesa",
    desc: "Crea la tua lista e spunta man mano che acquisti.",
    icon: ShoppingBasket,
    iconColor: "text-[hsl(140_16%_48%)]",
    bg: "bg-[hsl(140_12%_96%)]",
    image: shoppingImg,
    to: "/spesa",
  },
];


export function BottomNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const reminders = useReminders();
  const activeCount = reminders.filter((r) => !r.completedAt).length;

  // Preload illustrations as soon as the bottom nav mounts (idle).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const { requestIdleCallback: ric } = window as Window & {
      requestIdleCallback?: (cb: () => void) => number;
    };
    if (ric) ric(() => preloadCreateAssets());
    else window.setTimeout(preloadCreateAssets, 200);
  }, []);

  const isHome = pathname === "/";
  const { visible: hintVisible, dismiss: dismissHint } = useFabHint(activeCount, isHome);

  useEffect(() => {
    const handler = () => {
      dismissHint(true);
      stagePrefillDate(pathname === "/calendario" ? getCalendarSelection() : null);
      setOpen(true);
    };
    window.addEventListener("miricordi:open-create-sheet", handler);
    return () => window.removeEventListener("miricordi:open-create-sheet", handler);
  }, [pathname, dismissHint]);

  if (pathname.startsWith("/onboarding")) return null;
  if (pathname === "/nuovo" || pathname.startsWith("/nuovo/")) return null;
  if (pathname.startsWith("/reminder/")) return null;

  const FAB_PATHS = ["/", "/calendario"];
  const hideFab = !FAB_PATHS.includes(pathname);
  const showHint = hintVisible && !hideFab && !open;

  return (
    <>
      {!hideFab && !open && (
        <div className="fixed bottom-[58px] left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-0.5 pointer-events-none">
          {showHint && (
            <div
              className="mb-2 px-3 py-1.5 rounded-full bg-foreground text-background text-[12px] font-medium shadow-[0_8px_24px_-10px_rgba(0,0,0,0.35)] animate-fade-in pointer-events-auto whitespace-nowrap"
              role="status"
            >
              ✨ Tocca + per aggiungere qualcosa
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              dismissHint(true);
              // Se l'utente sta creando dal Calendario, eredita il giorno selezionato.
              stagePrefillDate(pathname === "/calendario" ? getCalendarSelection() : null);
              import("@/lib/analytics").then(({ capture }) =>
                capture("nuovo_tapped", { from: pathname }),
              );
              setOpen(true);
            }}
            className="flex flex-col items-center gap-0.5 tap-scale pointer-events-auto"
            aria-label="Nuovo promemoria"
          >
            <span className="size-11 rounded-full bg-primary text-primary-foreground grid place-items-center animate-fab-pulse motion-reduce:animate-none">
              <Plus className="size-5" strokeWidth={2.6} />
            </span>
            <span className="text-[10px] font-semibold text-primary tracking-wide">Nuovo</span>
          </button>
        </div>
      )}

      <nav
        className="fixed bottom-0 inset-x-0 z-40 bg-card/90 backdrop-blur-xl border-t border-border"
        style={{ paddingBottom: "max(env(safe-area-inset-bottom) - 14px, 0px)" }}
      >
        <ul className="grid grid-cols-3 max-w-md mx-auto h-12 items-center">
          {items.map(({ to, label, icon: Icon }) => {
            const active = pathname === to;
            return (
              <li key={to} className="h-full">
                <Link
                  to={to}
                  className={`h-full flex items-center justify-center gap-1.5 text-[12px] font-medium tap-scale ${
                    active ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <Icon className="size-[17px]" strokeWidth={active ? 2.4 : 2} />
                  <span className="leading-none">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerPortal>
          <DrawerOverlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-md" />
          <DrawerContent className="rounded-t-[32px] border-0 bg-background px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-2 shadow-2xl max-h-[94dvh] overflow-y-auto">
            <div className="mx-auto mt-1.5 mb-3 h-1.5 w-10 rounded-full bg-muted" />

            <div className="text-center mb-3">
              <h2 className="text-[19px] font-semibold tracking-tight text-foreground leading-tight">
                Cosa vuoi creare?
              </h2>
              <p className="text-[12.5px] text-muted-foreground/80 mt-0.5">
                Scegli il modo più adatto a te.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              {CARDS.map((c, i) => {
                const Icon = c.icon;
                const isFeatured = i === 0;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate({ to: c.to });
                    }}
                    style={{ animationDelay: `${i * 55}ms`, animationFillMode: "both" }}
                    className={`relative w-full text-left ${c.bg} rounded-[22px] pl-4 pr-3 py-2.5 overflow-hidden transition-all duration-300 active:scale-[0.98] min-h-[82px] animate-fade-in ${
                      isFeatured
                        ? "shadow-[0_1px_2px_rgba(0,0,0,0.025),0_8px_22px_-18px_rgba(109,40,217,0.22)] ring-1 ring-primary/[0.06]"
                        : "shadow-[0_1px_2px_rgba(0,0,0,0.02),0_8px_22px_-20px_rgba(0,0,0,0.12)]"
                    }`}
                  >
                    <img
                      src={c.image}
                      alt=""
                      aria-hidden
                      loading="eager"
                      decoding="sync"
                      fetchPriority="high"
                      width={512}
                      height={512}
                      className="pointer-events-none select-none absolute right-3 top-1/2 -translate-y-1/2 w-[78px] h-[78px] object-contain opacity-95"
                      style={{ filter: "saturate(0.92)" }}
                    />

                    <div className="relative z-[1] flex items-center gap-3 max-w-[62%]">
                      <div className="size-9 rounded-full bg-white/80 grid place-items-center shadow-[0_1px_2px_rgba(0,0,0,0.04)] shrink-0">
                        <Icon className={`size-[16px] ${c.iconColor}`} strokeWidth={2} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold tracking-tight text-foreground/90 leading-tight">
                          {c.title}
                        </div>
                        <div className="mt-0.5 text-[12px] text-foreground/50 leading-snug line-clamp-2">
                          {c.desc}
                        </div>
                      </div>
                    </div>

                    <ChevronRight
                      className="absolute right-2 top-1/2 -translate-y-1/2 size-4 text-foreground/25"
                      strokeWidth={2}
                    />

                  </button>
                );
              })}
            </div>


            <div className="flex justify-center mt-4">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Chiudi"
                className="size-10 rounded-full bg-muted/70 grid place-items-center text-foreground/60 active:scale-95 transition-transform"
              >
                <X className="size-[18px]" strokeWidth={2.2} />
              </button>
            </div>
          </DrawerContent>
        </DrawerPortal>
      </Drawer>
    </>
  );
}
