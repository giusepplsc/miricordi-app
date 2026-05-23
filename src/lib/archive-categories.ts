// Macro categorie dell'Archivio. Volutamente poche, niente sottocartelle.
// Manteniamo la classificazione fine (doc_type) ma per la UI raggruppiamo
// tutto in 6 macro coerenti e umane.

export type MacroCategory =
  | "documenti"
  | "garanzie"
  | "auto_viaggi"
  | "salute"
  | "acquisti"
  | "altro";

export type MacroMeta = {
  key: MacroCategory;
  label: string;
  emoji: string;
  /** Ordine di visualizzazione nell'Archivio. */
  order: number;
};

export const MACRO_CATEGORIES: MacroMeta[] = [
  { key: "documenti", label: "Documenti", emoji: "📄", order: 1 },
  { key: "garanzie", label: "Garanzie", emoji: "🛡️", order: 2 },
  { key: "auto_viaggi", label: "Auto & Viaggi", emoji: "🚗", order: 3 },
  { key: "salute", label: "Salute", emoji: "💊", order: 4 },
  { key: "acquisti", label: "Acquisti", emoji: "🛒", order: 5 },
  { key: "altro", label: "Altro", emoji: "⭐", order: 6 },
];

export function getMacro(key: MacroCategory): MacroMeta {
  return MACRO_CATEGORIES.find((m) => m.key === key) ?? MACRO_CATEGORIES[5];
}

/**
 * Mappa il `doc_type` (classificazione fine dell'AI) alla macro categoria UI.
 * Mantiene la logica in un solo posto: cambiare qui = cambia tutta l'app.
 */
export function macroFromDocType(docType: string | null | undefined): MacroCategory {
  switch (docType) {
    case "warranty":
      return "garanzie";
    case "parking_ticket":
    case "booking":
      return "auto_viaggi";
    case "pharmacy_receipt":
      return "salute";
    case "receipt":
      return "acquisti";
    case "document":
      return "documenti";
    default:
      return "altro";
  }
}

/**
 * Quando l'utente sceglie manualmente una macro, dobbiamo persistere un
 * `doc_type` coerente. Scegliamo il rappresentante più generico per ogni macro.
 */
export function defaultDocTypeForMacro(macro: MacroCategory): string {
  switch (macro) {
    case "documenti":
      return "document";
    case "garanzie":
      return "warranty";
    case "auto_viaggi":
      return "booking";
    case "salute":
      return "pharmacy_receipt";
    case "acquisti":
      return "receipt";
    case "altro":
    default:
      return "other";
  }
}
