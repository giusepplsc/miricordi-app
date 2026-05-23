import {
  Heart, Stethoscope, Home as HomeIcon, Briefcase, Gift, Plane,
  Pill, Activity, FileText, Calendar, Sparkles, Bell, Wallet, Backpack, Car,
  ShoppingCart, PartyPopper, ClipboardList, BookOpen, Palette, Users,
  MapPin, Trophy, GraduationCap, Shield, Wrench, Settings, CircleDot,
  Hotel, Ticket, BookMarked, Luggage, Zap, Hammer, Package, Video,
  FolderKanban, AlarmClock, IdCard, BadgeCheck, CreditCard, Cake,
  HeartHandshake, Star, type LucideIcon,
} from "lucide-react";

export type CategoryKey =
  | "famiglia"
  | "bambini"
  | "auto"
  | "salute"
  | "casa"
  | "lavoro"
  | "viaggi"
  | "documenti"
  | "relazioni"
  | "personalizzato";

export const CATEGORIES: Record<
  CategoryKey,
  { label: string; description: string; icon: LucideIcon; color: string; soft: string }
> = {
  famiglia: {
    label: "Famiglia",
    description: "spesa, eventi, commissioni",
    icon: Heart,
    color: "text-cat-family",
    soft: "bg-cat-family-soft",
  },
  bambini: {
    label: "Bambini & Scuola",
    description: "compiti, attività, sport",
    icon: Backpack,
    color: "text-cat-kids",
    soft: "bg-cat-kids-soft",
  },
  auto: {
    label: "Auto",
    description: "bollo, assicurazione, revisione",
    icon: Car,
    color: "text-cat-car",
    soft: "bg-cat-car-soft",
  },
  salute: {
    label: "Salute",
    description: "farmaci, visite, controlli",
    icon: Stethoscope,
    color: "text-cat-health",
    soft: "bg-cat-health-soft",
  },
  casa: {
    label: "Casa",
    description: "bollette, manutenzione, consegne",
    icon: HomeIcon,
    color: "text-cat-home",
    soft: "bg-cat-home-soft",
  },
  lavoro: {
    label: "Lavoro",
    description: "riunioni, progetti, scadenze",
    icon: Briefcase,
    color: "text-cat-work",
    soft: "bg-cat-work-soft",
  },
  viaggi: {
    label: "Viaggi",
    description: "voli, hotel, partenze",
    icon: Plane,
    color: "text-cat-travel",
    soft: "bg-cat-travel-soft",
  },
  documenti: {
    label: "Documenti & Scadenze",
    description: "carta identità, patente, passaporto",
    icon: Wallet,
    color: "text-cat-docs",
    soft: "bg-cat-docs-soft",
  },
  relazioni: {
    label: "Ricorrenze",
    description: "compleanni, anniversari, regali",
    icon: Gift,
    color: "text-cat-events",
    soft: "bg-cat-events-soft",
  },
  personalizzato: {
    label: "Personalizzato",
    description: "crea un promemoria tutto tuo",
    icon: Bell,
    color: "text-primary",
    soft: "bg-primary-soft",
  },
};

export const CATEGORY_LIST = Object.entries(CATEGORIES).map(([key, v]) => ({
  key: key as CategoryKey,
  ...v,
}));

// Categorie opzionali: nascoste di default, attivabili in onboarding o impostazioni
export const OPTIONAL_CATEGORIES: CategoryKey[] = ["bambini"];

// Tipi salute (sotto-tipi mostrati nella schermata Salute)
export const HEALTH_TYPES = [
  { key: "farmaci", label: "Farmaci", description: "Imposta promemoria per terapie e farmaci", icon: Pill, color: "text-cat-health", soft: "bg-cat-health-soft" },
  { key: "visita", label: "Visita medica", description: "Indica data e ora, ti ricorderemo l'appuntamento", icon: Calendar, color: "text-cat-travel", soft: "bg-cat-travel-soft" },
  { key: "terapia", label: "Terapia", description: "Cicli di terapia o trattamenti continuativi", icon: Stethoscope, color: "text-cat-family", soft: "bg-cat-family-soft" },
];

export const SUGGESTION_DESCRIPTIONS: Record<string, string> = {
  // Famiglia
  "Spesa": "Liste e cose da comprare",
  "Evento famiglia": "Pranzi, cene e occasioni",
  "Commissioni": "Cose pratiche da ricordare",
  "Altro famiglia": "Aggiungi un promemoria personalizzato",
  // Bambini & Scuola
  "Compiti": "Cose da fare per la scuola",
  "Attività bimbi": "Corsi, hobby e attività",
  "Riunione scuola": "Incontri con insegnanti",
  "Gita scolastica": "Uscite e gite con la classe",
  "Sport": "Allenamenti e partite",
  "Scadenza scuola": "Iscrizioni e date importanti",
  "Altro bambini": "Aggiungi un promemoria personalizzato",
  // Auto
  "Bollo": "Scadenze auto importanti",
  "Assicurazione": "Rinnovo polizza auto",
  "Revisione": "Controllo periodico obbligatorio",
  "Tagliando": "Manutenzione periodica",
  "Cambio gomme": "Estive, invernali e stagionali",
  "Parcheggio": "Scadenza sosta o ticket",
  "Altro auto": "Aggiungi un promemoria personalizzato",
  // Salute
  "Farmaci": "Terapie e medicinali da prendere",
  "Visita medica": "Appuntamenti con il medico",
  "Esame / Controllo": "Analisi e controlli periodici",
  "Terapia": "Cicli e trattamenti continuativi",
  "Altro salute": "Aggiungi un promemoria personalizzato",
  // Casa
  "Bollette": "Pagamenti e scadenze utenze",
  "Manutenzione": "Piccoli lavori e interventi",
  "Consegna / Ritiro pacco": "Spedizioni in arrivo o da ritirare",
  "Altro casa": "Aggiungi un promemoria personalizzato",
  // Lavoro
  "Riunione / Call": "Incontri e videochiamate",
  "Progetto": "Attività e consegne in corso",
  "Scadenza": "Date e deadline importanti",
  "Altro lavoro": "Aggiungi un promemoria personalizzato",
  // Viaggi
  "Volo": "Partenze e check-in",
  "Hotel": "Prenotazioni e soggiorni",
  "Check-in": "Procedure prima della partenza",
  "Documento viaggio": "Passaporto, visti e documenti",
  "Partenza": "Cose da preparare prima di partire",
  "Altro viaggio": "Aggiungi un promemoria personalizzato",
  // Documenti
  "Carta d'identità": "Scadenza del documento",
  "Patente": "Rinnovo e scadenza patente",
  "Passaporto": "Rinnovo e scadenza passaporto",
  "Tessera sanitaria": "Scadenza della tessera",
  "Carta credito / Bancomat": "Rinnovo carte e PIN",
  "Altro documenti": "Aggiungi un promemoria personalizzato",
  // Ricorrenze
  "Compleanno": "Date da non dimenticare",
  "Anniversario": "Ricorrenze importanti",
  "Evento speciale": "Occasioni da ricordare",
  "Regalo": "Pensieri e regali da preparare",
  "Altro ricorrenze": "Aggiungi un promemoria personalizzato",
};

export const SUGGESTION_ICONS: Record<string, LucideIcon> = {
  // Famiglia
  "Spesa": ShoppingCart,
  "Evento famiglia": PartyPopper,
  "Commissioni": ClipboardList,
  "Altro famiglia": Sparkles,
  // Bambini & Scuola
  "Compiti": BookOpen,
  "Attività bimbi": Palette,
  "Riunione scuola": Users,
  "Gita scolastica": MapPin,
  "Sport": Trophy,
  "Scadenza scuola": GraduationCap,
  "Altro bambini": Sparkles,
  // Auto
  "Bollo": FileText,
  "Assicurazione": Shield,
  "Revisione": Wrench,
  "Tagliando": Settings,
  "Cambio gomme": CircleDot,
  "Parcheggio": MapPin,
  "Altro auto": Sparkles,
  // Salute
  "Farmaci": Pill,
  "Visita medica": Calendar,
  "Esame / Controllo": Activity,
  "Terapia": Stethoscope,
  "Altro salute": FileText,
  // Casa
  "Bollette": Zap,
  "Manutenzione": Hammer,
  "Consegna / Ritiro pacco": Package,
  "Altro casa": Sparkles,
  // Lavoro
  "Riunione / Call": Video,
  "Progetto": FolderKanban,
  "Scadenza": AlarmClock,
  "Altro lavoro": Sparkles,
  // Viaggi
  "Volo": Plane,
  "Hotel": Hotel,
  "Check-in": Ticket,
  "Documento viaggio": BookMarked,
  "Partenza": Luggage,
  "Altro viaggio": Sparkles,
  // Documenti
  "Carta d'identità": IdCard,
  "Patente": BadgeCheck,
  "Passaporto": BookMarked,
  "Tessera sanitaria": Stethoscope,
  "Carta credito / Bancomat": CreditCard,
  "Altro documenti": FileText,
  // Ricorrenze
  "Compleanno": Cake,
  "Anniversario": HeartHandshake,
  "Evento speciale": Star,
  "Regalo": Gift,
  "Altro ricorrenze": Sparkles,
};

export const CATEGORY_SUGGESTIONS: Record<CategoryKey, string[]> = {
  famiglia: ["Spesa", "Evento famiglia", "Commissioni", "Altro famiglia"],
  bambini: ["Compiti", "Attività bimbi", "Riunione scuola", "Gita scolastica", "Sport", "Scadenza scuola", "Altro bambini"],
  auto: ["Bollo", "Assicurazione", "Revisione", "Tagliando", "Cambio gomme", "Parcheggio", "Altro auto"],
  salute: ["Farmaci", "Visita medica", "Terapia"],
  casa: ["Bollette", "Manutenzione", "Consegna / Ritiro pacco", "Altro casa"],
  lavoro: ["Riunione / Call", "Progetto", "Scadenza", "Altro lavoro"],
  viaggi: ["Volo", "Hotel", "Check-in", "Documento viaggio"],
  documenti: [
    "Carta d'identità",
    "Patente",
    "Passaporto",
    "Tessera sanitaria",
    "Carta credito / Bancomat",
    "Altro documenti",
  ],
  relazioni: ["Compleanno", "Anniversario", "Evento speciale"],
  personalizzato: [],
};

const ENABLED_KEY = "miricordi.categories";

type StoredCategoriesState = {
  enabled?: CategoryKey[];
  custom?: string[];
};

function readEnabledStorage(): CategoryKey[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ENABLED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCategoriesState;
    if (Array.isArray(parsed.enabled)) return parsed.enabled as CategoryKey[];
  } catch {
    /* ignore */
  }
  return null;
}

/** Categorie effettivamente mostrate all'utente nei picker.
 *  Le opzionali (bambini, auto) appaiono solo se esplicitamente abilitate. */
export function getEnabledCategoryList() {
  const enabled = readEnabledStorage();
  if (!enabled) {
    return CATEGORY_LIST.filter((c) => !OPTIONAL_CATEGORIES.includes(c.key));
  }
  const set = new Set(enabled);
  return CATEGORY_LIST.filter((c) => set.has(c.key));
}
