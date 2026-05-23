import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Bell, Check, ChevronRight, ShoppingCart, Plus, Sparkles, CalendarClock, Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { CATEGORIES, type CategoryKey } from "@/lib/categories";
import {
  useReminders, formatReminderDate, formatRelative, removeReminder, completeReminder,
  type StoredReminder,
} from "@/lib/reminders-store";
import { useShoppingList, deleteShoppingList } from "@/lib/shopping-store";
import { computeNextFireAt, zonedDateToUtc } from "@/lib/next-fire";
import { hydrateOnboardingStatus, resetOnboarding, isStandalone, isOnboarded } from "@/lib/onboarding-state";
import { hasRealInteraction } from "@/lib/activity-tracker";
import { getDisplayName, setDisplayName } from "@/lib/user-profile";
import { SwipeableReminder } from "@/components/swipeable-reminder";
import { SwipeToDelete } from "@/components/swipe-to-delete";
import { SmartSuggestion } from "@/components/smart-suggestion";
import { OnboardingHints } from "@/components/onboarding-hints";
import { PushOnboardingBanner } from "@/components/push-onboarding-banner";
import { WeatherCard } from "@/components/weather-card";
import { WeatherAdvice } from "@/components/weather-advice";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/")({ component: HomePage });

const DAY_MS = 86_400_000;
const EXPIRED_GRACE_MS = 2 * 60 * 60_000; // 2 ore

function getTz() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
}

// ── Header dinamico ───────────────────────────────────────────────
function pickGreeting(hour: number, todayCount: number, hasShopping: boolean): string {
  if (hour < 5)   return `Buonanotte 🌙`;
  if (hour < 12) {
    if (todayCount === 0 && !hasShopping) return `Una giornata leggera ti aspetta ☀️`;
    return `Buongiorno ☀️`;
  }
  if (hour < 18) {
    if (todayCount === 0 && !hasShopping) return `Oggi sembra tutto sotto controllo 😊`;
    if (todayCount >= 2) return `Hai ${todayCount} cose importanti oggi 📌`;
    return `Eccoti qua ✨`;
  }
  if (hour < 22) {
    if (todayCount === 0) return `Ci siamo quasi per oggi ✨`;
    return `Ancora una cosa o due, poi relax ✨`;
  }
  return `Buonanotte 🌙`;
}

function pickSubtitle(hour: number, todayCount: number): string {
  if (hour >= 22 || hour < 5) return "Domani è un altro giorno.";
  if (todayCount === 0) return "Goditi un po' di leggerezza mentale.";
  if (todayCount === 1) return "Una piccola cosa a cui pensare.";
  return "Te le ricordiamo noi al momento giusto.";
}

// ── Util reminder ─────────────────────────────────────────────────
type ViewReminder = {
  id: string;
  title: string;
  date: string;
  relative: string;
  category: CategoryKey;
  icon: typeof Bell;
  accent: string;
  occMs: number | null; // ms since epoch of next occurrence
};

function reminderOccurrenceMs(r: StoredReminder, tz: string, now: Date): number | null {
  const isRecurring = r.repeat && r.repeat !== "Mai" && r.repeat !== "Personalizzato";
  if (isRecurring) {
    const next = computeNextFireAt(r, tz, now) as unknown as Date | number | null;
    if (next == null) return null;
    return next instanceof Date ? next.getTime() : Number(next);
  }
  if (!r.date) return null;
  const t = (r.time && /^\d{2}:\d{2}$/.test(r.time)) ? r.time : "09:00";
  const d = zonedDateToUtc(r.date, t, tz);
  return d ? d.getTime() : null;
}

function toView(r: StoredReminder, occMs: number | null): ViewReminder {
  const cat = CATEGORIES[r.category as CategoryKey];
  return {
    id: r.id,
    title: r.title,
    date: formatReminderDate(r.date, r.time),
    relative: formatRelative(r.date),
    category: r.category as CategoryKey,
    icon: cat.icon,
    accent: cat.color,
    occMs,
  };
}

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function formatTimeUntil(occMs: number, now: number): string | null {
  const diff = occMs - now;
  if (diff <= 0) return null;
  const mins = Math.round(diff / 60_000);
  if (mins < 1) return "tra meno di 1 min";
  if (mins < 60) return `tra ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 72) return `tra ${hours}h`;
  const days = Math.round(hours / 24);
  return `tra ${days}g`;
}


// ── Hero card intelligente ────────────────────────────────────────
type Hero =
  | { kind: "shopping"; total: number; done: number }
  | { kind: "reminder"; r: ViewReminder; daysAway: number }
  | { kind: "empty" };

function pickHero(
  upcoming: ViewReminder[],
  shopping: { total: number; done: number; active: boolean },
  now: Date,
): Hero {
  // 1. priorità reminder oggi
  const todays = upcoming.filter((r) => r.occMs && isSameDay(new Date(r.occMs), now));
  if (todays.length > 0) {
    const r = todays[0];
    return { kind: "reminder", r, daysAway: 0 };
  }
  // 2. lista spesa attiva con cose ancora da comprare
  if (shopping.active && shopping.total - shopping.done > 0) {
    return { kind: "shopping", total: shopping.total, done: shopping.done };
  }
  // 3. prossimo reminder importante (entro 7 giorni)
  if (upcoming.length > 0) {
    const next = upcoming[0];
    if (next.occMs) {
      const days = Math.max(0, Math.round((next.occMs - now.getTime()) / DAY_MS));
      if (days <= 7) return { kind: "reminder", r: next, daysAway: days };
    }
  }
  return { kind: "empty" };
}

function HeroCard({ hero, imminentLabel }: { hero: Hero; imminentLabel?: string | null }) {
  if (hero.kind === "shopping") {
    const left = hero.total - hero.done;
    return (
      <Link
        to="/spesa"
        className="block rounded-3xl bg-gradient-to-br from-cat-family-soft via-cat-family-soft/80 to-card p-5 shadow-[0_10px_30px_-12px_rgb(0_0_0_/_0.14),0_2px_6px_-2px_rgb(0_0_0_/_0.06)] tap-scale animate-fade-in"
      >
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-2xl bg-card/80 grid place-items-center shrink-0 text-[26px]">
            🛒
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-semibold uppercase tracking-wide text-cat-family/80">
              Lista della spesa
            </div>
            <div className="text-[18px] font-semibold tracking-tight text-foreground mt-0.5">
              {left > 0 ? `Hai ${left} cose da comprare` : "Tutto preso ✨"}
            </div>
          </div>
          <ChevronRight className="size-5 text-foreground/50 shrink-0" />
        </div>
      </Link>
    );
  }

  if (hero.kind === "reminder") {
    const cat = CATEGORIES[hero.r.category];
    const Icon = hero.r.icon;
    const headline =
      hero.daysAway === 0 ? "Oggi" :
      hero.daysAway === 1 ? "Domani" :
      `Tra ${hero.daysAway} giorni`;
    return (
      <div className="relative animate-fade-in">
        {imminentLabel && (
          <span
            className={`absolute -top-2 left-3.5 z-20 inline-flex items-center h-5 px-2 rounded-full bg-card ${cat.color} text-[10.5px] font-semibold tracking-tight shadow-[0_3px_8px_-3px_rgb(0_0_0_/_0.16)] border border-border/40`}
          >
            {imminentLabel}
          </span>
        )}
        <SwipeableReminder
          id={hero.r.id}
          onDelete={(id) => removeReminder(id)}
          onComplete={(id) => removeReminder(id)}
          className="shadow-[0_8px_24px_-12px_rgb(0_0_0_/_0.10),0_2px_5px_-2px_rgb(0_0_0_/_0.04)]"
          surfaceClassName={`bg-gradient-to-br ${cat.soft} via-card to-card`}
        >
          <div className="flex items-start gap-3.5 p-4">
            <div className={`size-12 rounded-2xl ${cat.soft}/80 grid place-items-center shrink-0`}>
              <Icon className={`size-[22px] ${cat.color} opacity-90`} strokeWidth={2.2} />
            </div>
            <div className="flex-1 min-w-0 py-0.5">
              <div className={`text-[11px] font-semibold uppercase tracking-wide ${cat.color} opacity-80`}>
                {headline}
              </div>
              <div className="text-[15.5px] font-semibold tracking-tight text-foreground mt-1 leading-[1.25] line-clamp-2 break-words [overflow-wrap:anywhere]">
                {hero.r.title}
              </div>
            </div>
            <ChevronRight className="size-4 text-foreground/50 shrink-0 mt-1" />
          </div>
        </SwipeableReminder>
      </div>
    );
  }

  // empty
  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("miricordi:open-create-sheet"));
        }
      }}
      className="block w-full text-left rounded-3xl bg-card p-5 shadow-soft tap-scale animate-fade-in border border-dashed border-border"
    >
      <div className="flex items-center gap-4">
        <div className="size-14 rounded-2xl bg-primary-soft grid place-items-center shrink-0">
          <Sparkles className="size-6 text-primary" strokeWidth={2.2} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
            Per ora è tutto tranquillo
          </div>
          <div className="text-[17px] font-semibold tracking-tight text-foreground mt-0.5">
            Vuoi aggiungere qualcosa da ricordare?
          </div>
        </div>
        <div className="size-10 rounded-full bg-primary text-primary-foreground grid place-items-center shrink-0">
          <Plus className="size-5" strokeWidth={2.4} />
        </div>
      </div>
    </button>
  );
}

// ── Sezione lista riusabile ───────────────────────────────────────
function ReminderRow({
  r,
  delay,
  imminentLabel,
  tone = 0,
}: {
  r: ViewReminder;
  delay: number;
  imminentLabel?: string | null;
  tone?: number;
}) {
  const cat = CATEGORIES[r.category];
  const Icon = r.icon;
  // Variazione cromatica molto leggera tra card consecutive (soft/premium).
  // IMPORTANTE: tinte SOLIDE (no /alpha) altrimenti durante lo swipe si vedono
  // trasparire i pulsanti d'azione sotto e la card sembra "spezzarsi".
  const toneBg =
    tone % 3 === 1
      ? "bg-[oklch(0.985_0.005_280)]"
      : tone % 3 === 2
        ? "bg-[oklch(0.985_0.012_280)]"
        : "bg-card";
  return (
    <li className="relative animate-slide-up" style={{ animationDelay: `${delay}ms` }}>
      {imminentLabel && (
        <span
          className={`absolute -top-2 left-3.5 z-20 inline-flex items-center h-5 px-2 rounded-full bg-card ${cat.color} text-[10.5px] font-semibold tracking-tight shadow-[0_3px_8px_-3px_rgb(0_0_0_/_0.16)] border border-border/40`}
        >
          {imminentLabel}
        </span>
      )}
      <SwipeableReminder
        id={r.id}
        onDelete={(id) => removeReminder(id)}
        onComplete={(id) => removeReminder(id)}
        className="shadow-[0_3px_14px_-6px_rgb(0_0_0_/_0.08),0_1px_2px_-1px_rgb(0_0_0_/_0.04)]"
        surfaceClassName={toneBg}
      >
        <div className="relative flex items-start gap-3.5 p-3.5">
          <div className={`size-11 rounded-2xl ${cat.soft}/75 grid place-items-center shrink-0`}>
            <Icon className={`size-[20px] ${r.accent} opacity-90`} strokeWidth={2} />
          </div>
          <div className="flex-1 min-w-0 py-0.5">
            <div className="text-[15.5px] font-semibold tracking-tight leading-[1.25] line-clamp-1 break-words [overflow-wrap:anywhere]">
              {r.title}
            </div>
            <div className={`text-[12.5px] font-medium ${r.accent} opacity-90 mt-1`}>
              {r.date}
            </div>
          </div>
          <ChevronRight className="size-5 text-muted-foreground shrink-0 mt-1" />
        </div>
      </SwipeableReminder>
    </li>
  );
}

function ExpiredRow({ r, delay }: { r: ViewReminder; delay: number }) {
  const cat = CATEGORIES[r.category];
  const Icon = r.icon;
  const [done, setDone] = useState(false);

  // Etichetta soft "Scaduto X min/h fa"
  const label = (() => {
    if (r.occMs == null) return "Scaduto da poco";
    const mins = Math.max(1, Math.round((Date.now() - r.occMs) / 60_000));
    if (mins < 60) return `Scaduto ${mins} min fa`;
    const h = Math.round(mins / 60);
    return `Scaduto ${h} ${h === 1 ? "ora" : "ore"} fa`;
  })();

  const handleDone = () => {
    if (done) return;
    setDone(true);
    try {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        (navigator as Navigator).vibrate?.(10);
      }
    } catch { /* ignore */ }
    // attendi il fade-out prima di rimuovere dallo store
    window.setTimeout(() => completeReminder(r.id), 320);
  };

  return (
    <li
      className="animate-slide-up"
      style={{
        animationDelay: `${delay}ms`,
        transition: "opacity 320ms ease, transform 320ms cubic-bezier(0.32, 0.72, 0, 1)",
        opacity: done ? 0 : 1,
        transform: done ? "scale(0.97) translateY(-4px)" : "none",
      }}
    >
      <div className="flex items-start gap-3.5 bg-card/70 rounded-2xl p-3.5 shadow-soft opacity-90">
        <div className={`size-11 rounded-2xl ${cat.soft} grid place-items-center shrink-0 grayscale-[35%]`}>
          <Icon className={`size-[20px] ${r.accent} opacity-80`} strokeWidth={2} />
        </div>
        <Link to="/reminder/$id" params={{ id: r.id }} className="flex-1 min-w-0 py-0.5">
          <div className="text-[15.5px] font-semibold tracking-tight leading-[1.25] line-clamp-1 break-words [overflow-wrap:anywhere] text-foreground/80">
            {r.title}
          </div>
          <div className="text-[12.5px] font-medium text-muted-foreground mt-1">
            {label}
          </div>
        </Link>
        <button
          type="button"
          onClick={handleDone}
          aria-label="Segna come fatto"
          className="shrink-0 inline-flex items-center gap-1 h-8 px-3 mt-0.5 rounded-full bg-primary-soft text-primary text-[12.5px] font-semibold spring-press"
        >
          <Check className={`size-3.5 ${done ? "animate-check-pop" : ""}`} strokeWidth={2.6} />
          Fatto
        </button>
      </div>
    </li>
  );
}

function Section({
  title, hint, count, children, muted,
}: { title: string; hint?: string; count?: number; children: React.ReactNode; muted?: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2.5 ml-1">
        <h2
          className={
            muted
              ? "text-[12px] font-medium tracking-tight text-muted-foreground/75 inline-flex items-baseline gap-1.5"
              : "text-[13px] font-semibold tracking-tight text-foreground/80 inline-flex items-baseline gap-1.5"
          }
        >
          <span>{title}</span>
          {typeof count === "number" && count > 0 && (
            <span className="text-[10.5px] font-medium tabular-nums text-primary/55 tracking-tight">
              {count}
            </span>
          )}
        </h2>
        {hint && <span className="text-[11.5px] text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  );
}


// ── Pagina ────────────────────────────────────────────────────────
function HomePage() {
  const navigate = useNavigate();
  const stored = useReminders();
  const shopping = useShoppingList();

  const [ready, setReady] = useState(true);
  const [redirecting, setRedirecting] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    // Fast sync check: if no flag in localStorage/cookie, redirect immediately
    // (no flash). Async hydrate still runs for IDB fallback on iOS PWA.
    if (!isOnboarded()) {
      setRedirecting(true);
      navigate({ to: "/onboarding", replace: true });
    }
    let cancelled = false;
    hydrateOnboardingStatus().then((status) => {
      if (cancelled) return;
      // Fresh install detection: se la PWA è appena stata aggiunta all'home
      // (standalone, nessun reminder, nessuna lista spesa, nessuna interazione
      // vera tracciata) e l'unica prova del vecchio onboarding arriva da
      // storage persistenti di iOS (cookie/IDB), lo consideriamo una nuova
      // installazione. Se invece il flag è in localStorage è un completamento
      // appena valido e NON va resettato, altrimenti nasce il loop.
      if (
        status.completed &&
        status.source !== "localStorage" &&
        isStandalone() &&
        !hasRealInteraction() &&
        stored.length === 0 &&
        shopping.items.length === 0
      ) {
        resetOnboarding();
        setRedirecting(true);
        navigate({ to: "/onboarding", replace: true });
        return;
      }
      if (!status.completed) {
        setRedirecting(true);
        navigate({ to: "/onboarding", replace: true });
        return;
      }
      setReady(true);
    });
    return () => { cancelled = true; };
  }, [navigate, stored.length, shopping.items.length]);

  // Tick ogni 60s per rinfrescare relative time / header
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  // Quando la lista cambia (es. ho appena creato un reminder), forza un
  // refresh immediato di `now` così i bucket si ricalcolano contro l'orario
  // corrente — niente reminder che "appaiono in ritardo" per via del tick 60s.
  useEffect(() => {
    setNow(Date.now());
  }, [stored.length]);

  // Finestra di protezione: reminder creati negli ultimi X non vengono mai
  // auto-archiviati e restano sempre visibili nei bucket, anche se il loro
  // orario è già passato (es. utente crea oggi alle 14:00 un reminder con
  // ora di default 09:00 → deve comunque vederlo subito).
  const FRESH_REMINDER_MS = 24 * 60 * 60_000;

  const buckets = useMemo(() => {
    const tz = getTz();
    const nowDate = new Date(now);
    const nowMs = nowDate.getTime();
    const startOfToday = new Date(nowDate); startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(startOfToday.getTime() + DAY_MS - 1);
    const endOfTomorrow = new Date(startOfToday.getTime() + 2 * DAY_MS - 1);

    const today: ViewReminder[] = [];
    const tomorrow: ViewReminder[] = [];
    const later: ViewReminder[] = []; // tutto il resto futuro con data
    const expired: ViewReminder[] = []; // scaduti recenti (entro 2h) + appena creati
    let undatedCount = 0; // reminder senza data → vivono nel Calendario

    for (const r of stored) {
      if (r.completedAt) continue; // archiviati: non visibili nella Home
      const occ = reminderOccurrenceMs(r, tz, nowDate);
      const v = toView(r, occ);
      if (occ == null) {
        undatedCount++;
        continue;
      }
      const isFresh = nowMs - r.createdAt < FRESH_REMINDER_MS;
      // Reminder con orario troppo nel passato: lasciali al cleanup, MA se
      // l'utente li ha appena creati mostrali comunque in "Da completare".
      if (occ < nowMs - EXPIRED_GRACE_MS) {
        if (isFresh) expired.push(v);
        continue;
      }
      if (occ < nowMs) { expired.push(v); continue; }
      if (occ <= endOfToday.getTime()) today.push(v);
      else if (occ <= endOfTomorrow.getTime()) tomorrow.push(v);
      else later.push(v);
    }

    const byOcc = (a: ViewReminder, b: ViewReminder) =>
      (a.occMs ?? Infinity) - (b.occMs ?? Infinity);
    today.sort(byOcc); tomorrow.sort(byOcc); later.sort(byOcc);
    expired.sort((a, b) => (b.occMs ?? 0) - (a.occMs ?? 0)); // più recente in alto

    const upcomingFlat = [...today, ...tomorrow, ...later];
    return { today, tomorrow, later, expired, undatedCount, upcomingFlat };
  }, [stored, now]);

  // Auto-cleanup silenzioso: archivia reminder non ricorrenti scaduti da oltre
  // 2h. Non tocca mai i reminder appena creati (finestra FRESH_REMINDER_MS),
  // così un nuovo reminder non sparisce all'istante dalla Home.
  useEffect(() => {
    const tz = getTz();
    const nowDate = new Date(now);
    const nowMs = nowDate.getTime();
    for (const r of stored) {
      if (r.completedAt) continue;
      if (nowMs - r.createdAt < FRESH_REMINDER_MS) continue;
      const isRecurring = r.repeat && r.repeat !== "Mai" && r.repeat !== "Personalizzato";
      if (isRecurring) continue; // i ricorrenti hanno una prossima occorrenza
      const occ = reminderOccurrenceMs(r, tz, nowDate);
      if (occ != null && occ < nowMs - EXPIRED_GRACE_MS) {
        completeReminder(r.id);
      }
    }
  }, [stored, now]);

  const showShopping = !!shopping.savedAt && shopping.items.length > 0;
  const shoppingDone = shopping.items.filter((i) => i.done).length;
  const shoppingTotal = shopping.items.length;
  const shoppingCompleted = showShopping && shoppingDone === shoppingTotal;

  const hero = useMemo(
    () => pickHero(buckets.upcomingFlat, {
      total: shoppingTotal, done: shoppingDone, active: showShopping && !shoppingCompleted,
    }, new Date(now)),
    [buckets.upcomingFlat, shoppingTotal, shoppingDone, showShopping, shoppingCompleted, now],
  );

  // Evita duplicazione: il reminder mostrato nella hero non deve riapparire nelle sezioni sotto.
  const heroReminderId = hero.kind === "reminder" ? hero.r.id : null;
  const heroHidesShopping = hero.kind === "shopping";
  const visibleToday = heroReminderId
    ? buckets.today.filter((r) => r.id !== heroReminderId)
    : buckets.today;
  const visibleTomorrow = heroReminderId
    ? buckets.tomorrow.filter((r) => r.id !== heroReminderId)
    : buckets.tomorrow;
  const visibleLater = heroReminderId
    ? buckets.later.filter((r) => r.id !== heroReminderId)
    : buckets.later;
  const visibleExpired = heroReminderId
    ? buckets.expired.filter((r) => r.id !== heroReminderId)
    : buckets.expired;
  const showShoppingSection = showShopping && !heroHidesShopping;

  // Etichetta "tra X" sul promemoria più imminente.
  // Se la hero è un reminder con orario nelle prossime ~36h, la mostriamo lì;
  // altrimenti la mostriamo sulla prima row visibile (oggi → domani → prossimi giorni).
  const SHOW_IMMINENT_WITHIN_MS = 36 * 60 * 60 * 1000;
  const heroImminentLabel =
    hero.kind === "reminder" && hero.r.occMs != null && hero.r.occMs - now <= SHOW_IMMINENT_WITHIN_MS
      ? formatTimeUntil(hero.r.occMs, now)
      : null;
  const firstRowReminder = !heroImminentLabel
    ? (visibleToday[0] ?? visibleTomorrow[0] ?? visibleLater[0] ?? null)
    : null;
  const firstRowImminentLabel =
    firstRowReminder && firstRowReminder.occMs != null
      ? formatTimeUntil(firstRowReminder.occMs, now)
      : null;

  const [displayName, setDisplayNameState] = useState<string>(() => getDisplayName());
  const [editOpen, setEditOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(displayName);

  const hour = new Date(now).getHours();
  const greeting = pickGreeting(hour, buckets.today.length, showShopping && !shoppingCompleted);
  void pickSubtitle;

  const openEdit = () => { setNameDraft(displayName); setEditOpen(true); };
  const saveName = () => {
    const trimmed = nameDraft.trim();
    setDisplayName(trimmed);
    setDisplayNameState(trimmed);
    setEditOpen(false);
  };

  const isFullyEmpty =
    buckets.today.length + buckets.tomorrow.length + buckets.later.length + buckets.expired.length === 0
    && !showShopping;

  if (!ready || redirecting) return <div className="min-h-screen bg-background" />;

  return (
    <div className="pb-44">
      {/* Header dinamico */}
      <header className="px-5 pt-7 pb-3.5 flex items-start justify-between animate-fade-in">
        <div className="min-w-0 pr-3">
          <h1 key={greeting} className="text-[17px] font-medium tracking-tight leading-snug text-foreground animate-fade-in">
            {greeting}
          </h1>
          <div className="mt-1.5 flex items-center gap-1.5 text-[13.5px] text-muted-foreground leading-snug">
            <span key={displayName || "anon"} className="animate-fade-in truncate">
              {displayName ? `Ciao, ${displayName}` : "Ciao"}
            </span>
            <button
              type="button"
              onClick={openEdit}
              aria-label="Modifica nome"
              className="size-6 -my-1 grid place-items-center rounded-full text-muted-foreground/50 hover:text-foreground hover:bg-muted/60 transition-colors tap-scale shrink-0"
            >
              <Pencil className="size-3" strokeWidth={2} />
            </button>
          </div>
        </div>
        <button
          className="size-10 grid place-items-center rounded-full tap-scale shrink-0"
          aria-label="Notifiche"
          onClick={() => navigate({ to: "/profilo" })}
        >
          <Bell className="size-5" strokeWidth={2} />
        </button>
      </header>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-semibold tracking-tight">
              Come possiamo chiamarti?
            </DialogTitle>
          </DialogHeader>
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="Il tuo nome"
            maxLength={32}
            autoFocus
            onKeyDown={(e) => { if (e.key === "Enter") saveName(); }}
            className="w-full bg-muted/50 rounded-2xl px-4 py-3 text-[16px] font-medium border border-transparent focus:border-primary/40 focus:outline-none placeholder:text-muted-foreground/70"
          />
          <DialogFooter className="flex-row gap-2 sm:gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="flex-1 rounded-2xl py-3 text-[14px] font-semibold bg-muted text-foreground tap-scale"
            >
              Annulla
            </button>
            <button
              type="button"
              onClick={saveName}
              className="flex-1 rounded-2xl py-3 text-[14px] font-semibold bg-primary text-primary-foreground tap-scale"
            >
              Salva
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="px-5">
        <PushOnboardingBanner />
      </div>

      {/* Hero card */}
      <section className="px-5">
        <HeroCard hero={hero} imminentLabel={heroImminentLabel} />
      </section>

      {/* Suggerimenti onboarding — solo se l'utente ha pochi reminder attivi */}
      <OnboardingHints activeRemindersCount={buckets.upcomingFlat.length + buckets.expired.length} />

      {/* Suggerimento smart (uno alla volta) */}
      {!isFullyEmpty && (
        <div className="mt-5">
          <SmartSuggestion />
        </div>
      )}

      {/* Sezioni */}
      <section className="px-5 mt-6 space-y-7">
        {/* Oggi — tutti i promemoria di oggi con tempo mancante */}
        {visibleToday.length > 0 && (
          <Section title="Oggi" count={visibleToday.length}>
            <ul className="space-y-2.5">
              {visibleToday.map((r, i) => (
                <ReminderRow
                  key={r.id}
                  r={r}
                  delay={i * 50}
                  tone={i}
                  imminentLabel={r.occMs != null ? formatTimeUntil(r.occMs, now) : null}
                />
              ))}
            </ul>
          </Section>
        )}

        {/* Lista spesa */}
        {showShoppingSection && (
          <Section title="Lista della spesa">
            <SwipeToDelete
              className="rounded-2xl shadow-soft"
              onDelete={() => { deleteShoppingList(); toast("Lista eliminata"); }}
              onTap={() => navigate({ to: "/spesa" })}
            >
              <div
                draggable={false}
                className="block bg-card rounded-2xl p-3.5 tap-scale animate-slide-up cursor-pointer select-none"
              >
                <div className="flex items-center gap-3">
                  <div className="size-11 rounded-full bg-cat-family-soft grid place-items-center shrink-0">
                    <ShoppingCart className="size-5 text-cat-family" strokeWidth={2} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="text-[15px] font-semibold truncate">Lista della spesa</div>
                      {shoppingCompleted && (
                        <span className="inline-flex items-center gap-1 shrink-0 rounded-full bg-primary-soft text-primary px-2 py-0.5 text-[11px] font-semibold">
                          <Check className="size-3" strokeWidth={2.6} />
                          Completata
                        </span>
                      )}
                    </div>
                    <div className="text-[12.5px] font-medium text-cat-family">
                      {shoppingDone} su {shoppingTotal} acquistati
                    </div>
                  </div>
                  <ChevronRight className="size-5 text-muted-foreground shrink-0" />
                </div>
              </div>
            </SwipeToDelete>
            {shoppingCompleted && (
              <button
                type="button"
                onClick={() => { deleteShoppingList(); toast("Lista eliminata"); }}
                className="mt-2 text-[13px] font-semibold text-primary px-2 py-1 tap-scale"
              >
                Cancella lista
              </button>
            )}
          </Section>
        )}

        {/* Domani — massimo 2 promemoria */}
        {visibleTomorrow.length > 0 && (
          <Section title="Domani" count={visibleTomorrow.length}>
            <ul className="space-y-2.5">
              {visibleTomorrow.slice(0, 2).map((r, i) => (
                <ReminderRow
                  key={r.id}
                  r={r}
                  delay={i * 50}
                  tone={i}
                  imminentLabel={r.occMs != null ? formatTimeUntil(r.occMs, now) : null}
                />
              ))}
            </ul>
            {visibleTomorrow.length > 2 && (
              <Link
                to="/calendario"
                className="mt-2.5 ml-1 inline-flex items-center gap-1 text-[12.5px] font-medium text-primary/75 tap-scale"
              >
                Vedi tutti
                <ChevronRight className="size-3.5" strokeWidth={2.2} />
              </Link>
            )}
          </Section>
        )}

        {/* Prossimi giorni — card prominente verso il futuro */}
        {visibleLater.length > 0 && (
          <Link
            to="/calendario"
            className="block rounded-2xl bg-gradient-to-br from-primary-soft/70 via-card to-card p-4 shadow-[0_6px_20px_-10px_rgb(0_0_0_/_0.10),0_1px_3px_-1px_rgb(0_0_0_/_0.04)] tap-scale animate-fade-in"
          >
            <div className="flex items-center gap-3.5">
              <div className="size-12 rounded-2xl bg-primary-soft grid place-items-center shrink-0">
                <CalendarClock className="size-[22px] text-primary" strokeWidth={2} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[15.5px] font-semibold tracking-tight text-foreground">
                  Prossimi giorni
                </div>
                <div className="text-[12.5px] font-medium text-primary/80 mt-0.5">
                  {visibleLater.length === 1 ? "1 promemoria in arrivo" : `${visibleLater.length} promemoria in arrivo`}
                </div>
              </div>
              <ChevronRight className="size-5 text-primary/70 shrink-0" />
            </div>
          </Link>
        )}

        {/* CTA verso il Calendario per i promemoria senza data */}
        {buckets.undatedCount > 0 && (
          <Link
            to="/calendario"
            className="block rounded-2xl bg-card/80 backdrop-blur p-3.5 shadow-soft tap-scale animate-fade-in"
          >
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-full bg-primary-soft grid place-items-center shrink-0">
                <CalendarClock className="size-5 text-primary" strokeWidth={2} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-semibold tracking-tight">
                  {buckets.undatedCount === 1
                    ? "1 promemoria senza data"
                    : `${buckets.undatedCount} promemoria senza data`}
                </div>
                <div className="text-[12.5px] text-muted-foreground">
                  Vedili tutti nel Calendario
                </div>
              </div>
              <ChevronRight className="size-5 text-muted-foreground shrink-0" />
            </div>
          </Link>
        )}

        {/* Ti sei ricordato? — scaduti recenti (entro 2h). In fondo: priorità psicologica più bassa rispetto al futuro. */}
        {visibleExpired.length > 0 && (
          <Section title="Ti sei ricordato?" muted hint={visibleExpired.length > 1 ? `${visibleExpired.length} cose` : undefined}>
            <ul className="space-y-2.5">
              {visibleExpired.map((r, i) => <ExpiredRow key={r.id} r={r} delay={i * 50} />)}
            </ul>
          </Section>
        )}

        {/* Meteo — piccolo dettaglio quotidiano */}
        <WeatherAdvice />
        <WeatherCard />


      </section>
    </div>
  );
}

