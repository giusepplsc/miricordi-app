// Tiene traccia del giorno selezionato nel Calendario per pre-compilare i form.
let selectedYmd: string | null = null;

export function setCalendarSelection(ymd: string | null) {
  selectedYmd = ymd;
}

export function getCalendarSelection(): string | null {
  return selectedYmd;
}

const PREFILL_DATE_KEY = "prefill:date";
const PREFILL_TITLE_KEY = "prefill:title";

export function stagePrefillDate(ymd: string | null) {
  if (typeof window === "undefined") return;
  if (ymd) sessionStorage.setItem(PREFILL_DATE_KEY, ymd);
  else sessionStorage.removeItem(PREFILL_DATE_KEY);
}

export function consumePrefillDate(): string | null {
  if (typeof window === "undefined") return null;
  const v = sessionStorage.getItem(PREFILL_DATE_KEY);
  if (v) sessionStorage.removeItem(PREFILL_DATE_KEY);
  return v;
}

// Legge la data senza consumarla: serve per i form a sezioni/sottocategorie
// dove il drawer viene riaperto più volte (es. CategoryScreen, Salute).
export function peekPrefillDate(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(PREFILL_DATE_KEY);
}

export function clearPrefillDate() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(PREFILL_DATE_KEY);
}

export function stagePrefillTitle(title: string | null) {
  if (typeof window === "undefined") return;
  if (title) sessionStorage.setItem(PREFILL_TITLE_KEY, title);
  else sessionStorage.removeItem(PREFILL_TITLE_KEY);
}

export function consumePrefillTitle(): string | null {
  if (typeof window === "undefined") return null;
  const v = sessionStorage.getItem(PREFILL_TITLE_KEY);
  if (v) sessionStorage.removeItem(PREFILL_TITLE_KEY);
  return v;
}
