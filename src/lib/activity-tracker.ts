// Local activity tracker — fondamenta del sistema reminder intelligente.
// Persiste in localStorage; nessun dato sensibile, nessuna chiamata cloud.
//
// Tiene traccia di:
//  - quando l'app è stata installata (prima apertura)
//  - se l'utente ha avuto una "vera interazione" (creato un reminder o
//    salvato una lista spesa) — usato per fermare l'onboarding
//  - history dei suggerimenti smart mostrati / dismessi / accettati,
//    necessaria per i rate-limit globali (max 2/settimana, max 1 attivo,
//    stop dopo 2 dismiss, stop se accettato).

import { useSyncExternalStore } from "react";

const KEY = "miricordi.activity.v1";

export type SuggestionRecord = {
  shown: number;
  lastShownAt: number;
  dismissed: number;
  acceptedAt: number | null;
};

export type ActivityState = {
  installedAt: number;
  firstInteractionAt: number | null;
  appOpens: number;
  lastOpenAt: number;
  suggestions: Record<string, SuggestionRecord>;
  /** Timestamp dell'ultimo suggerimento smart mostrato in Home. */
  lastSuggestionShownAt: number | null;
  /** Inizio della settimana corrente (lunedì 00:00 locale, ms). */
  weekStart: number;
  /** Quanti suggerimenti smart distinti già mostrati nella settimana corrente. */
  weeklyShownCount: number;
};

function startOfWeek(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  // 0=Sun..6=Sat → vogliamo lunedì come inizio
  const day = d.getDay();
  const diff = (day + 6) % 7; // giorni dal lunedì
  d.setDate(d.getDate() - diff);
  return d.getTime();
}

function defaults(): ActivityState {
  const now = Date.now();
  return {
    installedAt: now,
    firstInteractionAt: null,
    appOpens: 0,
    lastOpenAt: now,
    suggestions: {},
    lastSuggestionShownAt: null,
    weekStart: startOfWeek(now),
    weeklyShownCount: 0,
  };
}

function read(): ActivityState {
  if (typeof window === "undefined") return defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<ActivityState>;
    return { ...defaults(), ...parsed, suggestions: parsed.suggestions ?? {} };
  } catch {
    return defaults();
  }
}

let state: ActivityState = read();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function persist() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

function rolloverWeekIfNeeded() {
  const currentWeek = startOfWeek();
  if (state.weekStart !== currentWeek) {
    state = { ...state, weekStart: currentWeek, weeklyShownCount: 0 };
    persist();
  }
}

/** Chiamare al primo render del root. Idempotente. */
export function markAppOpen() {
  rolloverWeekIfNeeded();
  state = {
    ...state,
    appOpens: state.appOpens + 1,
    lastOpenAt: Date.now(),
  };
  persist();
  emit();
}

/**
 * Chiamare quando l'utente ha fatto qualcosa di significativo (creato un
 * reminder, salvato una lista spesa). Una sola volta: setta il timestamp
 * della prima interazione vera, che ferma definitivamente la sequenza
 * onboarding push.
 */
export function markFirstInteraction() {
  if (state.firstInteractionAt) return;
  state = { ...state, firstInteractionAt: Date.now() };
  persist();
  emit();
}

export function hasRealInteraction(): boolean {
  return state.firstInteractionAt !== null;
}

export function getActivityState(): ActivityState {
  return state;
}

export function getSuggestionRecord(id: string): SuggestionRecord | undefined {
  return state.suggestions[id];
}

export function recordSuggestionShown(id: string) {
  rolloverWeekIfNeeded();
  const prev = state.suggestions[id];
  const now = Date.now();
  // Conta come "nuovo per la settimana" solo se non era già stato mostrato
  // in questa settimana corrente.
  const isNewThisWeek = !prev || prev.lastShownAt < state.weekStart;
  state = {
    ...state,
    lastSuggestionShownAt: now,
    weeklyShownCount: state.weeklyShownCount + (isNewThisWeek ? 1 : 0),
    suggestions: {
      ...state.suggestions,
      [id]: {
        shown: (prev?.shown ?? 0) + 1,
        lastShownAt: now,
        dismissed: prev?.dismissed ?? 0,
        acceptedAt: prev?.acceptedAt ?? null,
      },
    },
  };
  persist();
  emit();
}

export function recordSuggestionDismissed(id: string) {
  const prev = state.suggestions[id];
  state = {
    ...state,
    suggestions: {
      ...state.suggestions,
      [id]: {
        shown: prev?.shown ?? 0,
        lastShownAt: prev?.lastShownAt ?? Date.now(),
        dismissed: (prev?.dismissed ?? 0) + 1,
        acceptedAt: prev?.acceptedAt ?? null,
      },
    },
  };
  persist();
  emit();
}

export function recordSuggestionAccepted(id: string) {
  const prev = state.suggestions[id];
  const now = Date.now();
  state = {
    ...state,
    suggestions: {
      ...state.suggestions,
      [id]: {
        shown: prev?.shown ?? 0,
        lastShownAt: prev?.lastShownAt ?? now,
        dismissed: prev?.dismissed ?? 0,
        acceptedAt: now,
      },
    },
  };
  persist();
  emit();
}

/** Limiti globali: max 2 suggerimenti smart distinti a settimana. */
export function canShowAnotherSuggestionThisWeek(): boolean {
  rolloverWeekIfNeeded();
  return state.weeklyShownCount < 2;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      state = read();
      cb();
    }
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

const DEFAULT_ACTIVITY_STATE: ActivityState = defaults();
const getSnapshot = () => state;
const getServerSnapshot = () => DEFAULT_ACTIVITY_STATE;

export function useActivity() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
