// Intent / template_type: identifica il "tipo di promemoria" scelto dall'utente
// quando clicca un suggerimento o un template iniziale. È salvato insieme al
// reminder e usato dal dispatcher push per scegliere la frase contestuale,
// indipendentemente da come l'utente modifica il titolo.

export type Intent =
  | "birthday"
  | "anniversary"
  | "shopping"
  | "homework"
  | "kids_activity"
  | "kids_sport"
  | "school"
  | "trip"
  | "work_meeting"
  | "project"
  | "medication"
  | "medical_visit"
  | "document"
  | "payment"
  | "travel"
  | "home"
  | "delivery"
  | "car"
  | "family"
  | "warranty"
  | "parking"
  | "quick";

// Tono: premium, minimal, naturale. Una sola idea per frase. Emoji sobrie.
// Mai "torna nell'app". Set unificato — rotazione casuale automatica.

const QUICK_PHRASES: readonly string[] = [
  "⏱️ Ti ricordi questa cosa?",
  "✓ Segnato al momento giusto.",
  "📌 Prima che ti sfugga.",
];

const DOCUMENTS_PHRASES: readonly string[] = [
  "📄 Meglio controllarlo oggi.",
  "⌛ Questa scadenza si avvicina.",
  "🪪 Un promemoria utile per te.",
];

const CAR_PHRASES: readonly string[] = [
  "🚘 Meglio pensarci ora.",
  "🔧 La prossima scadenza si avvicina.",
  "⛽ Controlla questo promemoria auto.",
];

const HEALTH_PHRASES: readonly string[] = [
  "💊 È il momento di controllare.",
  "🩺 Meglio non dimenticarlo.",
  "📋 Controlla questo promemoria salute.",
];

const TRAVEL_PHRASES: readonly string[] = [
  "✈️ Il viaggio si avvicina.",
  "🧳 Meglio organizzarsi in anticipo.",
  "🌍 Controlla i dettagli del viaggio.",
];

const ANNIVERSARY_PHRASES: readonly string[] = [
  "🎉 C'è una data importante in arrivo.",
  "📅 Meglio non dimenticare questo momento.",
  "🎁 Un promemoria che conta.",
];

const SHOPPING_PHRASES: readonly string[] = [
  "🛒 Ti manca qualcosa?",
  "📝 Meglio segnarlo subito.",
  "✓ La tua lista ti aspetta.",
];

const GENERIC_PHRASES: readonly string[] = [
  "🔔 Un piccolo promemoria per te.",
  "✓ Ci siamo ricordati di avvisarti.",
  "✨ Non dimenticare!",
];

export const INTENT_PHRASES: Record<Intent, readonly string[]> = {
  birthday: ANNIVERSARY_PHRASES,
  anniversary: ANNIVERSARY_PHRASES,
  shopping: SHOPPING_PHRASES,
  homework: GENERIC_PHRASES,
  kids_activity: GENERIC_PHRASES,
  kids_sport: GENERIC_PHRASES,
  school: GENERIC_PHRASES,
  trip: TRAVEL_PHRASES,
  work_meeting: GENERIC_PHRASES,
  project: GENERIC_PHRASES,
  medication: HEALTH_PHRASES,
  medical_visit: HEALTH_PHRASES,
  document: DOCUMENTS_PHRASES,
  payment: DOCUMENTS_PHRASES,
  travel: TRAVEL_PHRASES,
  home: GENERIC_PHRASES,
  delivery: GENERIC_PHRASES,
  car: CAR_PHRASES,
  family: GENERIC_PHRASES,
  quick: QUICK_PHRASES,
  warranty: DOCUMENTS_PHRASES,
  parking: DOCUMENTS_PHRASES,
};

export const ALL_INTENTS = Object.keys(INTENT_PHRASES) as Intent[];

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// Mapping suggerimento esatto → intent. Le chiavi devono coincidere con
// le stringhe di CATEGORY_SUGGESTIONS / HEALTH_TYPES / SmartSuggestion.prefill.
const SUGGESTION_MAP: Record<string, Intent> = {
  // ricorrenze
  "compleanno": "birthday",
  "onomastico": "birthday",
  "regalo": "shopping",
  "anniversario": "anniversary",
  "evento speciale": "family",
  "altro ricorrenze": "family",
  // famiglia
  "spesa": "shopping",
  "ricordati di comprare…": "shopping",
  "ricordati di comprare...": "shopping",
  "ricordati di comprare": "shopping",
  "evento famiglia": "family",
  "commissioni": "family",
  "altro famiglia": "family",
  // bambini & scuola
  "compiti": "homework",
  "attivita bimbi": "kids_activity",
  "riunione scuola": "school",
  "gita scolastica": "trip",
  "sport": "kids_sport",
  "scadenza scuola": "school",
  "altro bambini": "kids_activity",
  // auto
  "bollo": "car",
  "assicurazione": "car",
  "revisione": "car",
  "tagliando": "car",
  "cambio gomme": "car",
  "altro auto": "car",
  // salute
  "farmaci": "medication",
  "visita medica": "medical_visit",
  "esame / controllo": "medical_visit",
  "esame controllo": "medical_visit",
  "terapia": "medication",
  "altro salute": "medical_visit",
  // casa
  "bollette": "payment",
  "manutenzione": "home",
  "consegna / ritiro pacco": "delivery",
  "consegna ritiro pacco": "delivery",
  "altro casa": "home",
  // lavoro
  "riunione / call": "work_meeting",
  "riunione call": "work_meeting",
  "progetto": "project",
  "scadenza": "project",
  "altro lavoro": "work_meeting",
  // viaggi
  "volo": "travel",
  "hotel": "travel",
  "check-in": "travel",
  "documento viaggio": "travel",
  "partenza": "travel",
  "altro viaggio": "travel",
  // documenti
  "carta d'identita": "document",
  "passaporto": "document",
  "patente": "document",
  "tessera sanitaria": "document",
  "carta credito / bancomat": "document",
  "carta credito bancomat": "document",
  "altro documenti": "document",
};

// Match esatto sul testo del suggerimento cliccato.
export function intentFromSuggestion(s: string | null | undefined): Intent | undefined {
  if (!s) return undefined;
  const k = norm(s);
  if (SUGGESTION_MAP[k]) return SUGGESTION_MAP[k];
  if (k.startsWith("ricordati di comprare")) return "shopping";
  return undefined;
}

// Keyword nel titolo finale, usate solo come fallback se l'intent non è salvato.
const TITLE_KEYWORDS: Array<{ intent: Intent; keywords: string[] }> = [
  { intent: "birthday", keywords: ["compleanno", "compleanni", "auguri", "buon compleanno", "onomastico"] },
  { intent: "anniversary", keywords: ["anniversario", "san valentino"] },
  { intent: "shopping", keywords: ["spesa", "comprare", "compra", "supermercato", "ricordati di comprare"] },
  { intent: "homework", keywords: ["compiti", "lezione", "studio"] },
  { intent: "school", keywords: ["scadenza scuola", "riunione scuola", "scuola", "iscrizione scuola", "pagella"] },
  { intent: "kids_activity", keywords: ["bimbi", "bambini", "asilo", "scuola materna"] },
  { intent: "kids_sport", keywords: ["allenamento", "calcio", "nuoto", "danza", "basket", "sport"] },
  { intent: "trip", keywords: ["gita", "uscita didattica"] },
  { intent: "work_meeting", keywords: ["riunione", "meeting", "call", "chiamata di lavoro"] },
  { intent: "project", keywords: ["progetto", "deadline", "presentazione", "scadenza progetto"] },
  { intent: "medication", keywords: ["farmaco", "farmaci", "medicina", "pillola", "terapia", "antibiotico", "sciroppo", "gocce"] },
  { intent: "medical_visit", keywords: ["visita", "medico", "dottore", "dentista", "controllo", "esame", "analisi", "vaccino", "ecografia"] },
  { intent: "car", keywords: ["bollo", "assicurazione auto", "revisione auto", "tagliando", "gomme", "auto", "macchina"] },
  { intent: "document", keywords: ["documento", "documenti", "passaporto", "carta d'identita", "patente", "bancomat", "tessera"] },
  { intent: "payment", keywords: ["pagamento", "pagare", "bolletta", "bollette", "fattura", "rata", "bonifico", "tasse", "f24"] },
  { intent: "delivery", keywords: ["pacco", "consegna", "ritiro pacco", "corriere", "spedizione"] },
  { intent: "travel", keywords: ["volo", "viaggio", "partenza", "treno", "hotel", "check-in", "valigia", "aeroporto", "imbarco"] },
  { intent: "home", keywords: ["casa", "manutenzione", "idraulico", "elettricista", "pulizie", "condominio", "affitto"] },
  { intent: "family", keywords: ["famiglia", "mamma", "papa", "nonna", "nonno", "commissioni"] },
];

export function intentFromTitle(title: string | null | undefined): Intent | undefined {
  if (!title) return undefined;
  const t = norm(title);
  for (const row of TITLE_KEYWORDS) {
    if (row.keywords.some((k) => t.includes(norm(k)))) return row.intent;
  }
  return undefined;
}

const CATEGORY_FALLBACK: Record<string, Intent> = {
  relazioni: "birthday",
  famiglia: "family",
  bambini: "kids_activity",
  auto: "car",
  documenti: "document",
  salute: "medical_visit",
  casa: "home",
  lavoro: "work_meeting",
  viaggi: "travel",
};

export function pickPhrase(
  intent: Intent | null | undefined,
  title: string | null | undefined,
  category: string | null | undefined,
): string {
  const resolved: Intent | undefined =
    (intent && INTENT_PHRASES[intent] ? intent : undefined) ??
    intentFromTitle(title) ??
    (category ? CATEGORY_FALLBACK[category] : undefined);
  const phrases = resolved ? INTENT_PHRASES[resolved] : GENERIC_PHRASES;
  return phrases[Math.floor(Math.random() * phrases.length)];
}
