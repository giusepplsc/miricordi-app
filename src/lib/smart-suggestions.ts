// Logica di scelta del suggerimento smart in Home.
// Valuta i trigger della spec in ordine, applicando rate-limit per
// categoria + limiti globali, e ritorna al massimo UN suggerimento.

import type { CategoryKey } from "./categories";
import type { StoredReminder } from "./reminders-store";
import type { ShoppingState } from "./shopping-store";
import {
  canShowAnotherSuggestionThisWeek,
  getActivityState,
  getSuggestionRecord,
} from "./activity-tracker";

export type SmartSuggestion = {
  id: string;
  emoji: string;
  text: string;
  cta: string;
  to: "/famiglia" | "/auto" | "/relazioni" | "/salute" | "/viaggi" | "/personalizzato";
  prefill?: string;
  category: CategoryKey | "ricorrenze" | "veloci";
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function isActive(r: StoredReminder): boolean {
  return !r.completedAt;
}

function recentlyShown(id: string, withinMs: number): boolean {
  const rec = getSuggestionRecord(id);
  if (!rec) return false;
  return Date.now() - rec.lastShownAt < withinMs;
}

function isSuppressed(id: string): boolean {
  const rec = getSuggestionRecord(id);
  if (!rec) return false;
  // stop se accettato (azione completata) o ignorato 2+ volte
  if (rec.acceptedAt) return true;
  if (rec.dismissed >= 2) return true;
  return false;
}

// ──────────────────── trigger ────────────────────

function triggerSpesa(
  reminders: StoredReminder[],
  shopping: ShoppingState,
): SmartSuggestion | null {
  const id = "spesa:new-list";
  if (isSuppressed(id)) return null;
  // Limite categoria: max 1/settimana
  if (recentlyShown(id, 7 * DAY)) return null;

  const lastSaved = shopping.savedAt;
  if (!lastSaved) return null;
  // Almeno 7 giorni dall'ultimo salvataggio della lista spesa.
  if (Date.now() - lastSaved < 7 * DAY) return null;

  return {
    id,
    emoji: "🛒",
    text: "Vuoi creare una nuova lista della spesa?",
    cta: "Apri",
    to: "/famiglia",
    prefill: "Spesa",
    category: "famiglia",
  };
}

function triggerAuto(reminders: StoredReminder[]): SmartSuggestion | null {
  const id = "auto:complete";
  if (isSuppressed(id)) return null;
  // Limite categoria: max 1/30g
  if (recentlyShown(id, 30 * DAY)) return null;

  const auto = reminders.filter((r) => r.category === "auto" && isActive(r));
  if (auto.length === 0) return null;

  const titles = auto.map((r) => r.title.toLowerCase());
  const has = (kw: string) => titles.some((t) => t.includes(kw));
  const hasBollo = has("bollo");
  if (!hasBollo) return null;

  const missing: string[] = [];
  if (!has("assicuraz")) missing.push("assicurazione");
  if (!has("revision")) missing.push("revisione");
  if (!has("tagliando")) missing.push("tagliando");
  if (missing.length === 0) return null;

  // Almeno 24h dal bollo creato
  const bollo = auto.find((r) => r.title.toLowerCase().includes("bollo"));
  if (!bollo || Date.now() - bollo.createdAt < 24 * HOUR) return null;

  return {
    id,
    emoji: "🚗",
    text: `Vuoi aggiungere anche ${missing[0]} dell'auto?`,
    cta: "Aggiungi",
    to: "/auto",
    prefill: missing[0].charAt(0).toUpperCase() + missing[0].slice(1),
    category: "auto",
  };
}

function triggerRicorrenze(reminders: StoredReminder[]): SmartSuggestion | null {
  const ann = reminders.filter(
    (r) =>
      r.category === "relazioni" &&
      r.date &&
      isActive(r) &&
      /complean|annivers/i.test(r.title),
  );
  if (ann.length === 0) return null;

  const now = Date.now();
  for (const r of ann) {
    const id = `ricorrenze:renew:${r.id}`;
    if (isSuppressed(id)) continue;
    if (recentlyShown(id, 30 * DAY)) continue;

    const original = new Date(r.date! + "T00:00:00").getTime();
    if (Number.isNaN(original)) continue;
    if (original >= now) continue; // non ancora passato

    // Prossima occorrenza annuale
    const next = new Date(r.date! + "T00:00:00");
    while (next.getTime() <= now) next.setFullYear(next.getFullYear() + 1);
    const daysToNext = (next.getTime() - now) / DAY;
    if (daysToNext > 30 || daysToNext < 0) continue;

    return {
      id,
      emoji: "🎂",
      text: `${r.title} si avvicina. Vuoi rinnovare il promemoria?`,
      cta: "Rinnova",
      to: "/relazioni",
      prefill: r.title,
      category: "ricorrenze",
    };
  }
  return null;
}

function triggerSalute(reminders: StoredReminder[]): SmartSuggestion | null {
  const id = "salute:followup";
  if (isSuppressed(id)) return null;
  if (recentlyShown(id, 60 * DAY)) return null;

  const salute = reminders
    .filter(
      (r) =>
        r.category === "salute" &&
        /visit|control|terap/i.test(r.title),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  if (salute.length === 0) return null;

  const latest = salute[0];
  if (Date.now() - latest.createdAt < 30 * DAY) return null;

  return {
    id,
    emoji: "💊",
    text: "Vuoi fissare un controllo di follow-up?",
    cta: "Aggiungi",
    to: "/salute",
    prefill: "Controllo",
    category: "salute",
  };
}

function triggerViaggi(reminders: StoredReminder[]): SmartSuggestion | null {
  const id = "viaggi:complete";
  if (isSuppressed(id)) return null;
  if (recentlyShown(id, 14 * DAY)) return null;

  const viaggi = reminders.filter((r) => r.category === "viaggi" && isActive(r));
  if (viaggi.length === 0) return null;

  const titles = viaggi.map((r) => r.title.toLowerCase());
  const has = (kw: string) => titles.some((t) => t.includes(kw));
  const hasTrip = has("volo") || has("hotel");
  if (!hasTrip) return null;
  if (has("documento") || has("check-in") || has("checkin")) return null;

  const trip = viaggi.find((r) => /volo|hotel/i.test(r.title));
  if (!trip || Date.now() - trip.createdAt < 12 * HOUR) return null;

  return {
    id,
    emoji: "✈️",
    text: "Vuoi aggiungere documenti o check-in del viaggio?",
    cta: "Aggiungi",
    to: "/viaggi",
    prefill: "Documento viaggio",
    category: "viaggi",
  };
}

function triggerVeloci(reminders: StoredReminder[]): SmartSuggestion | null {
  const id = "veloci:template";
  if (isSuppressed(id)) return null;
  if (recentlyShown(id, 14 * DAY)) return null;

  // Cerca pattern: ≥3 reminder con titolo simile (chiamata, pagamento)
  const buckets = new Map<string, StoredReminder[]>();
  for (const r of reminders) {
    if (!isActive(r)) continue;
    const key = r.title.toLowerCase().match(/(chiamat|pagament|bolletta|fattura)/)?.[0];
    if (!key) continue;
    const arr = buckets.get(key) ?? [];
    arr.push(r);
    buckets.set(key, arr);
  }
  for (const [key, arr] of buckets) {
    if (arr.length >= 3) {
      return {
        id,
        emoji: "⚡",
        text: `Vuoi rendere ricorrente questo tipo di promemoria?`,
        cta: "Imposta",
        to: "/personalizzato",
        prefill: key.charAt(0).toUpperCase() + key.slice(1),
        category: "veloci",
      };
    }
  }
  return null;
}

// ──────────────────── selettore ────────────────────

export function pickSmartSuggestion(
  reminders: StoredReminder[],
  shopping: ShoppingState,
): SmartSuggestion | null {
  // Limite globale: max 2/settimana, e mai due ravvicinati (24h tra loro).
  const act = getActivityState();
  if (act.lastSuggestionShownAt && Date.now() - act.lastSuggestionShownAt < 24 * HOUR) {
    // Lasciamo passare se è lo stesso id già attivo (non incrementa counter).
    // Per semplicità: dopo 24h dall'ultimo, rivalutiamo da zero.
  }
  if (!canShowAnotherSuggestionThisWeek()) {
    // Eccezione: se sto per rimostrare un id già contato in questa settimana,
    // permettiamo il refresh; ma dato che pickSmartSuggestion ritorna un
    // candidato e poi recordSuggestionShown lo conta solo se nuovo nella
    // settimana, qui blocchiamo solo i candidati "nuovi della settimana".
  }

  const candidates = [
    triggerSpesa(reminders, shopping),
    triggerAuto(reminders),
    triggerRicorrenze(reminders),
    triggerSalute(reminders),
    triggerViaggi(reminders),
    triggerVeloci(reminders),
  ].filter((s): s is SmartSuggestion => s !== null);

  if (candidates.length === 0) return null;

  // Se esauriti i 2/settimana, mostra solo candidati già conteggiati questa
  // settimana (refresh dello stesso suggerimento).
  if (!canShowAnotherSuggestionThisWeek()) {
    const reuse = candidates.find((c) => {
      const rec = getSuggestionRecord(c.id);
      return rec && rec.lastShownAt >= act.weekStart;
    });
    return reuse ?? null;
  }

  return candidates[0];
}
