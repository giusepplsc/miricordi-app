// Server functions for the "Scatta e te lo ricordiamo" feature.
// Uploads an image to private storage, runs Lovable AI vision to extract
// structured info, stores the record, and returns a contextual suggestion.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type DocType =
  | "parking_ticket"
  | "warranty"
  | "receipt"
  | "pharmacy_receipt"
  | "booking"
  | "document"
  | "other";

const DOC_TYPES: DocType[] = [
  "parking_ticket",
  "warranty",
  "receipt",
  "pharmacy_receipt",
  "booking",
  "document",
  "other",
];

export type ArchiveItem = {
  id: string;
  device_id: string;
  storage_path: string;
  mime: string;
  doc_type: DocType;
  title: string;
  vendor: string | null;
  purchase_date: string | null;
  expires_at: string | null;
  amount_cents: number | null;
  summary: string | null;
  linked_reminder_id: string | null;
  archive_visible: boolean;
  created_at: string;
  updated_at: string;
};

export type Suggestion = {
  prompt: string;
  /**
   * "natural_deadline" → il documento ha una scadenza chiara (parcheggio, garanzia, prenotazione…)
   *   → mostriamo un suggerimento preciso con data.
   * "no_deadline" → ricevuta/documento senza scadenza naturale (es. PagoPA pagata)
   *   → niente promemoria automatico, solo opzione manuale.
   */
  kind: "natural_deadline" | "no_deadline";
  reminder?: {
    title: string;
    date?: string; // YYYY-MM-DD
    time?: string; // HH:mm
    intent?: string;
    note?: string;
    /** Anticipo notifica suggerito in base al tipo di evento (es. "30 minuti prima"). */
    notify?: string;
  };
};

/**
 * Heuristica di anticipo notifica "umano" per i documenti scattati.
 * - parcheggio breve (<2h alla scadenza) → 15 min prima, abbastanza per non correre
 * - parcheggio normale → 30 min prima
 * - volo/treno/viaggio → 2 ore prima
 * - visita/appuntamento generico → 1 ora prima
 * - bolletta / pagamento / documento con scadenza → 1 giorno prima
 * - garanzia → 1 settimana prima
 */
function smartParkingNotify(expires: Date): string {
  const minutesUntil = (expires.getTime() - Date.now()) / 60_000;
  return minutesUntil > 0 && minutesUntil < 120 ? "15 minuti prima" : "30 minuti prima";
}

const TRAVEL_KEYWORDS = /\b(volo|aereo|aeroport|imbarco|gate|treno|stazione|binario|biglietto|trenitalia|italo|nave|traghett|crocier|bus|pullman|flixbus|flight|airport|train|station)\b/i;
function isTravelBooking(item: ArchiveItem): boolean {
  const haystack = `${item.title ?? ""} ${item.summary ?? ""} ${item.vendor ?? ""}`;
  return TRAVEL_KEYWORDS.test(haystack);
}

const PAYMENT_KEYWORDS = /\b(bollett|pagopa|pagament|fattur|scadenza pagamento|f24|imu|tari|tarsu|canone|rata|mutuo|premio|assicuraz)\b/i;
function isPayment(item: ArchiveItem): boolean {
  const haystack = `${item.title ?? ""} ${item.summary ?? ""} ${item.vendor ?? ""}`;
  return PAYMENT_KEYWORDS.test(haystack);
}

// Soft guard rails per la feature "Scatta e te lo ricordiamo".
const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);
const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB hard limit lato server
const DAILY_DEVICE_LIMIT = 15; // analisi/giorno per device

const inputSchema = z.object({
  imageBase64: z.string().min(64).max(12_000_000),
  mime: z
    .string()
    .min(3)
    .max(64)
    .refine((m) => ALLOWED_MIMES.has(m.toLowerCase()), {
      message: "Formato non supportato",
    }),
  deviceId: z.string().min(1).max(128),
});

// Magic-byte sniffing per evitare upload mascherati da immagine.
function sniffImageMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP")
    return "image/webp";
  // HEIC/HEIF: ftyp box at offset 4
  if (buf.slice(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.slice(8, 12).toString("ascii");
    if (["heic", "heix", "mif1", "msf1", "heif"].includes(brand)) return "image/heic";
  }
  return null;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}
function ymd(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function hm(d: Date) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildSuggestion(item: ArchiveItem): Suggestion {
  const expires = item.expires_at ? new Date(item.expires_at) : null;
  const expiresDateStr = expires ? formatItalianDate(expires) : null;

  switch (item.doc_type) {
    case "parking_ticket": {
      if (expires) {
        return {
          kind: "natural_deadline",
          prompt: `🅿️ Vuoi un avviso prima della scadenza del parcheggio (${expiresDateStr} alle ${hm(expires)})?`,
          reminder: {
            title: item.title || "Scadenza parcheggio",
            date: ymd(expires),
            time: hm(expires),
            intent: "parking",
            notify: smartParkingNotify(expires),
          },
        };
      }
      return {
        kind: "no_deadline",
        prompt: "🅿️ Ticket parcheggio analizzato. Come vuoi salvarlo?",
        reminder: { title: item.title || "Parcheggio", intent: "parking" },
      };
    }
    case "warranty": {
      const base = item.purchase_date ? new Date(item.purchase_date) : new Date();
      const due = new Date(base);
      due.setMonth(due.getMonth() + 24);
      return {
        kind: "natural_deadline",
        prompt: `🛡️ Vuoi che ti ricordiamo la scadenza della garanzia il ${formatItalianDate(due)}?`,
        reminder: {
          title: item.title || "Scadenza garanzia",
          date: ymd(due),
          intent: "warranty",
          note: item.vendor ? `Garanzia ${item.vendor}` : undefined,
          notify: "1 settimana prima",
        },
      };
    }
    case "pharmacy_receipt":
      return {
        kind: "no_deadline",
        prompt: "💊 Ricevuta farmacia analizzata. Come vuoi salvarla?",
        reminder: { title: item.title || "Farmaco", intent: "medication" },
      };
    case "booking": {
      if (expires) {
        const travel = isTravelBooking(item);
        return {
          kind: "natural_deadline",
          prompt: travel
            ? `✈️ Vuoi un avviso 2 ore prima della partenza il ${expiresDateStr}?`
            : `📅 Vuoi che ti ricordiamo l'appuntamento il ${expiresDateStr}?`,
          reminder: {
            title: item.title || (travel ? "Partenza" : "Appuntamento"),
            date: ymd(expires),
            time: hm(expires),
            intent: travel ? "trip" : "work_meeting",
            notify: travel ? "2 ore prima" : "1 ora prima",
          },
        };
      }
      return {
        kind: "no_deadline",
        prompt: "📅 Prenotazione analizzata. Come vuoi salvarla?",
        reminder: { title: item.title || "Prenotazione", intent: "work_meeting" },
      };
    }
    case "receipt":
      if (expires) {
        const payment = isPayment(item);
        return {
          kind: "natural_deadline",
          prompt: payment
            ? `💳 Vuoi un promemoria il giorno prima della scadenza (${expiresDateStr})?`
            : `🧾 Vuoi che ti ricordiamo la scadenza del ${expiresDateStr}?`,
          reminder: {
            title: item.title || "Scadenza",
            date: ymd(expires),
            intent: payment ? "payment" : "document",
            notify: "1 giorno prima",
          },
        };
      }
      return {
        kind: "no_deadline",
        prompt: "📦 Ricevuta analizzata. Come vuoi salvarla?",
        reminder: { title: item.title || "Ricevuta", intent: "document" },
      };
    case "document":
      if (expires) {
        return {
          kind: "natural_deadline",
          prompt: `📄 Vuoi che ti ricordiamo la scadenza il ${expiresDateStr}?`,
          reminder: {
            title: item.title || "Documento",
            date: ymd(expires),
            intent: "document",
            notify: "1 giorno prima",
          },
        };
      }
      return {
        kind: "no_deadline",
        prompt: "📄 Documento analizzato. Come vuoi salvarlo?",
        reminder: { title: item.title || "Documento", intent: "document" },
      };
    default:
      return {
        kind: "no_deadline",
        prompt: "📦 Analizzato. Come vuoi salvarlo?",
        reminder: { title: item.title || "Promemoria", intent: "quick" },
      };
  }
}

const IT_MONTHS = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];
function formatItalianDate(d: Date): string {
  return `${d.getDate()} ${IT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

type Extracted = {
  doc_type: DocType;
  title: string;
  vendor: string | null;
  purchase_date: string | null;
  expires_at: string | null;
  amount_cents: number | null;
  summary: string | null;
};

function tryParseJson(s: string): Record<string, unknown> | null {
  if (!s) return null;
  // strip markdown fences ```json ... ```
  const cleaned = s
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    /* fallthrough */
  }
  // try to find first {...} block
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      return JSON.parse(m[0]);
    } catch {
      /* ignore */
    }
  }
  return null;
}

function parseArgsValue(v: unknown): Record<string, unknown> | null {
  if (!v) return null;
  if (typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  if (typeof v === "string") return tryParseJson(v);
  return null;
}

function firstMessage(json: unknown): Record<string, unknown> | null {
  if (!json || typeof json !== "object") return null;
  const choices = (json as { choices?: unknown }).choices;
  if (!Array.isArray(choices)) return null;
  const first = choices[0];
  if (!first || typeof first !== "object") return null;
  const message = (first as { message?: unknown }).message;
  return message && typeof message === "object" ? (message as Record<string, unknown>) : null;
}

function firstToolArguments(msg: Record<string, unknown> | null): unknown {
  const toolCalls = msg?.tool_calls;
  if (!Array.isArray(toolCalls)) return null;
  const first = toolCalls[0];
  if (!first || typeof first !== "object") return null;
  const fn = (first as { function?: unknown }).function;
  if (!fn || typeof fn !== "object") return null;
  return (fn as { arguments?: unknown }).arguments;
}

function messageText(msg: unknown): string | null {
  if (!msg || typeof msg !== "object") return null;
  const content = (msg as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const text = content
      .map((part) => {
        if (typeof part === "string") return part;
        if (!part || typeof part !== "object") return "";
        const p = part as { text?: unknown; content?: unknown };
        return typeof p.text === "string" ? p.text : typeof p.content === "string" ? p.content : "";
      })
      .filter(Boolean)
      .join("\n")
      .trim();
    return text || null;
  }
  return null;
}

function normalizeText(v: unknown, fallback: string | null = null, max = 180): string | null {
  if (typeof v !== "string") return fallback;
  const s = v.trim().replace(/\s+/g, " ");
  if (!s) return fallback;
  return s.slice(0, max);
}

function parseAmountCents(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.round(v);
  if (typeof v !== "string") return null;
  const cleaned = v.replace(/[^\d,.-]/g, "").trim();
  if (!cleaned) return null;
  const normalized =
    cleaned.includes(",") && cleaned.includes(".")
      ? cleaned.replace(/\./g, "").replace(",", ".")
      : cleaned.replace(",", ".");
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

function normalizeDateOnly(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const eu = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  const y = iso ? Number(iso[1]) : eu ? Number(eu[3].length === 2 ? `20${eu[3]}` : eu[3]) : null;
  const m = iso ? Number(iso[2]) : eu ? Number(eu[2]) : null;
  const d = iso ? Number(iso[3]) : eu ? Number(eu[1]) : null;
  if (!y || !m || !d) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

function normalizeTimestamp(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s) return null;
  const dateOnly = normalizeDateOnly(s);
  if (dateOnly && /^\d{4}-\d{2}-\d{2}$/.test(s)) return `${dateOnly}T09:00:00.000Z`;
  const d = new Date(s);
  return Number.isFinite(d.getTime())
    ? d.toISOString()
    : dateOnly
      ? `${dateOnly}T09:00:00.000Z`
      : null;
}

function normalizeDocType(v: unknown): DocType {
  const raw = typeof v === "string" ? v.trim().toLowerCase() : "";
  if ((DOC_TYPES as string[]).includes(raw)) return raw as DocType;
  if (/farmacia|pharmacy|medicin/.test(raw)) return "pharmacy_receipt";
  if (/parcheggio|parking|ticket/.test(raw)) return "parking_ticket";
  if (/garanzia|warranty/.test(raw)) return "warranty";
  if (/ricevuta|scontrino|receipt/.test(raw)) return "receipt";
  if (/prenotazione|booking|appuntament/.test(raw)) return "booking";
  if (/document/.test(raw)) return "document";
  return "other";
}

function normalizeExtracted(args: Record<string, unknown>): Extracted {
  const doc_type = normalizeDocType(args.doc_type);
  const amount_cents = parseAmountCents(args.amount_cents) ?? parseAmountCents(args.amount);
  return {
    doc_type,
    title: normalizeText(args.title, "Documento", 80) ?? "Documento",
    vendor: normalizeText(args.vendor, null, 80),
    purchase_date: normalizeDateOnly(args.purchase_date),
    expires_at: normalizeTimestamp(args.expires_at),
    amount_cents,
    summary: normalizeText(args.summary, null, 220),
  };
}

// Soglie balance (USD) — log di warning quando il gateway le segnala bassi.
const AI_BALANCE_WARN_USD = 5;
const AI_BALANCE_CRIT_USD = 1;

function checkBalanceHeaders(res: Response) {
  // Il gateway può esporre header tipo x-ratelimit-remaining-credits / x-credit-balance.
  const candidates = ["x-credit-balance", "x-ratelimit-remaining-credits", "x-balance-usd"];
  for (const h of candidates) {
    const raw = res.headers.get(h);
    if (!raw) continue;
    const v = parseFloat(raw);
    if (!Number.isFinite(v)) continue;
    if (v <= AI_BALANCE_CRIT_USD) console.error(`[archive AI] BALANCE CRITICO ${h}=${v}`);
    else if (v <= AI_BALANCE_WARN_USD) console.warn(`[archive AI] balance basso ${h}=${v}`);
    return;
  }
}

async function callGateway(body: unknown): Promise<unknown> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("LOVABLE_API_KEY mancante");
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  checkBalanceHeaders(res);
  if (res.status === 429) throw new Error("RATE_LIMIT");
  if (res.status === 402) {
    console.error("[archive AI] PAYMENT_REQUIRED — balance esaurito sul workspace");
    throw new Error("PAYMENT_REQUIRED");
  }
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    console.error(`[archive AI] gateway ${res.status}: ${t.slice(0, 400)}`);
    throw new Error(`AI gateway ${res.status}`);
  }
  return res.json();
}

// Pass 1: structured extraction via tool calling.
async function structuredExtract(dataUrl: string): Promise<Extracted | null> {
  const body = {
    model: "google/gemini-3-flash-preview",
    messages: [
      {
        role: "system",
        content:
          "Analizzi foto di documenti italiani: ticket parcheggio, garanzie, ricevute, ricevute farmacia, prenotazioni, documenti vari. Estrai dati strutturati. Fuso Europe/Rome. Se non sei sicuro, lascia null. Non inventare scadenze.",
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Analizza questa immagine e chiama lo strumento extract_document.",
          },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
    tools: [
      {
        type: "function",
        function: {
          name: "extract_document",
          description: "Estrae dati strutturati dal documento mostrato in foto.",
          parameters: {
            type: "object",
            properties: {
              doc_type: { type: "string", enum: DOC_TYPES },
              title: { type: "string", description: "Titolo breve umano (max 60 caratteri)." },
              vendor: { type: ["string", "null"] },
              purchase_date: { type: ["string", "null"], description: "YYYY-MM-DD" },
              expires_at: {
                type: ["string", "null"],
                description: "ISO 8601 con offset, es. 2025-06-12T18:30:00+02:00",
              },
              amount_cents: { type: ["integer", "null"] },
              summary: {
                type: ["string", "null"],
                description: "Riassunto italiano max 140 caratteri.",
              },
            },
            additionalProperties: true,
          },
        },
      },
    ],
    tool_choice: { type: "function", function: { name: "extract_document" } },
  };

  let json: unknown;
  try {
    json = await callGateway(body);
  } catch (e) {
    if (e instanceof Error && (e.message === "RATE_LIMIT" || e.message === "PAYMENT_REQUIRED"))
      throw e;
    return null;
  }

  const msg = firstMessage(json);
  let args = parseArgsValue(firstToolArguments(msg));
  // Fallback: some models put JSON in content despite tool_choice.
  const contentText = messageText(msg);
  if (!args && contentText) {
    args = tryParseJson(contentText);
  }
  if (!args) {
    console.error("[archive AI] no extraction; raw message:", JSON.stringify(msg)?.slice(0, 600));
    return null;
  }
  return normalizeExtracted(args);
}

// Pass 2: lightweight text fallback. Just gives summary + maybe date + amount.
async function lightExtract(dataUrl: string): Promise<Partial<Extracted> | null> {
  const body = {
    model: "google/gemini-3-flash-preview",
    messages: [
      {
        role: "system",
        content:
          'Sei un OCR gentile. Restituisci SOLO JSON valido con questa forma esatta: {"title":string,"summary":string,"purchase_date":string|null,"amount_cents":number|null}. purchase_date in formato YYYY-MM-DD. amount_cents intero (centesimi). Nessun testo fuori dal JSON.',
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Estrai un titolo breve, un riassunto in italiano (max 140 caratteri), la data principale e l'importo totale se visibili.",
          },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
  };
  let json: unknown;
  try {
    json = await callGateway(body);
  } catch {
    return null;
  }
  const content = messageText(firstMessage(json));
  if (!content) return null;
  const parsed = tryParseJson(content);
  if (!parsed) return null;
  return normalizeExtracted({ doc_type: "other", ...parsed });
}

async function callVisionAI(imageBase64: string, mime: string): Promise<Extracted> {
  const dataUrl = `data:${mime};base64,${imageBase64}`;
  // Pass 1
  const primary = await structuredExtract(dataUrl);
  const needsLightPass =
    !primary ||
    primary.title === "Documento" ||
    !primary.summary ||
    (!primary.purchase_date && !primary.amount_cents);
  if (primary && !needsLightPass) return primary;

  // Pass 2 — partial fallback
  const light = await lightExtract(dataUrl);
  if (light) {
    return {
      doc_type: primary?.doc_type ?? "other",
      title: light.title || primary?.title || "Documento",
      vendor: primary?.vendor ?? null,
      purchase_date: light.purchase_date ?? primary?.purchase_date ?? null,
      expires_at: primary?.expires_at ?? null,
      amount_cents: light.amount_cents ?? primary?.amount_cents ?? null,
      summary: light.summary ?? primary?.summary ?? null,
    };
  }
  if (primary) return primary;
  throw new Error("AI: nessuna estrazione");
}

export const analyzeDocument = createServerFn({ method: "POST" })
  .inputValidator((d) => inputSchema.parse(d))
  .handler(async ({ data }) => {
    // 0a. Decode + size check (hard server-side limit).
    const buf = Buffer.from(data.imageBase64, "base64");
    if (buf.length === 0) throw new Error("Immagine vuota");
    if (buf.length > MAX_IMAGE_BYTES) throw new Error("FILE_TOO_LARGE");

    // 0b. Magic-byte sniff: il MIME dichiarato deve combaciare col contenuto reale.
    const sniffed = sniffImageMime(buf);
    if (!sniffed) throw new Error("INVALID_IMAGE");
    const declared = data.mime.toLowerCase().replace("image/jpg", "image/jpeg");
    if (sniffed !== declared && !(sniffed === "image/heic" && declared === "image/heif")) {
      console.warn(`[archive] mime mismatch declared=${declared} sniffed=${sniffed}`);
      // accettiamo comunque ma usiamo il MIME reale per evitare upload mascherati
    }
    const safeMime = sniffed;

    // 0c. Rate limit soft per device: max DAILY_DEVICE_LIMIT analisi/giorno.
    const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: recent, error: countErr } = await supabaseAdmin
      .from("archive_items")
      .select("id", { count: "exact", head: true })
      .eq("device_id", data.deviceId)
      .gte("created_at", sinceIso);
    if (countErr) console.warn(`[archive] rate-limit count error: ${countErr.message}`);
    if ((recent ?? 0) >= DAILY_DEVICE_LIMIT) throw new Error("DAILY_LIMIT");

    // 1. Upload originale nel bucket privato.
    const ext = safeMime.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "bin";
    const id = crypto.randomUUID();
    const path = `${data.deviceId}/${id}.${ext}`;
    const up = await supabaseAdmin.storage.from("archive").upload(path, buf, {
      contentType: safeMime,
      upsert: false,
    });
    if (up.error) throw new Error(`Upload storage: ${up.error.message}`);

    // 2. Estrazione AI (con fallback "other"). Usa safeMime.
    let extracted: Awaited<ReturnType<typeof callVisionAI>>;
    try {
      extracted = await callVisionAI(data.imageBase64, safeMime);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "AI errore";
      // Propaga errori "duri" così il client può mostrare il messaggio giusto.
      if (msg === "RATE_LIMIT" || msg === "PAYMENT_REQUIRED") throw e;
      extracted = {
        doc_type: "other",
        title: "Foto salvata",
        vendor: null,
        purchase_date: null,
        expires_at: null,
        amount_cents: null,
        summary: `Salvata senza analisi (${msg}).`,
      };
    }

    const payload = {
      id,
      device_id: data.deviceId,
      storage_path: path,
      mime: safeMime,
      doc_type: extracted.doc_type,
      title: normalizeText(extracted.title, "Documento", 80) ?? "Documento",
      vendor: normalizeText(extracted.vendor, null, 80),
      purchase_date: normalizeDateOnly(extracted.purchase_date),
      expires_at: normalizeTimestamp(extracted.expires_at),
      amount_cents: Number.isFinite(extracted.amount_cents) ? extracted.amount_cents : null,
      summary: normalizeText(extracted.summary, null, 220),
      // Di default il documento NON compare nell'Archivio: l'utente sceglie poi
      // se attaccarlo solo al promemoria (resta nascosto) o promuoverlo.
      archive_visible: false,
    };

    // 3. Insert record. Se un campo AI sporco viene rifiutato dal DB, salva comunque un record utile.
    let ins = await supabaseAdmin.from("archive_items").insert(payload).select("*").single();
    if (ins.error || !ins.data) {
      console.error(
        `[archive] DB insert failed after AI parse: ${ins.error?.message ?? "unknown"}`,
      );
      ins = await supabaseAdmin
        .from("archive_items")
        .insert({
          ...payload,
          doc_type: "other",
          title: payload.title || "Documento salvato",
          vendor: null,
          purchase_date: null,
          expires_at: null,
          amount_cents: null,
          summary: payload.summary || "Documento salvato con analisi parziale.",
        })
        .select("*")
        .single();
    }
    if (ins.error || !ins.data) throw new Error(`DB insert: ${ins.error?.message ?? "unknown"}`);

    const item = ins.data as ArchiveItem;
    const suggestion = buildSuggestion(item);
    return { item, suggestion };
  });

export const listArchiveItems = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ deviceId: z.string().min(1).max(128) }).parse(d))
  .handler(async ({ data }) => {
    try {
      const { data: rows, error } = await supabaseAdmin
        .from("archive_items")
        .select("*")
        .eq("device_id", data.deviceId)
        .eq("archive_visible", true)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) {
        console.error("[archive list] db error:", error.message);
        return [];
      }
      const items = (rows ?? []) as ArchiveItem[];
      const signed = await Promise.all(
        items.map(async (it) => {
          try {
            const r = await supabaseAdmin.storage
              .from("archive")
              .createSignedUrl(it.storage_path, 3600);
            return typeof r?.data?.signedUrl === "string" ? r.data.signedUrl : null;
          } catch (e) {
            console.error("[archive list] sign url failed:", String(e));
            return null;
          }
        }),
      );
      // Ritorno DTO puro per evitare problemi di serializzazione (seroval).
      return items.map((it, i) => ({
        id: String(it.id),
        device_id: String(it.device_id),
        storage_path: String(it.storage_path),
        mime: String(it.mime),
        doc_type: it.doc_type,
        title: String(it.title),
        vendor: it.vendor ?? null,
        purchase_date: it.purchase_date ?? null,
        expires_at: it.expires_at ?? null,
        amount_cents: it.amount_cents ?? null,
        summary: it.summary ?? null,
        linked_reminder_id: it.linked_reminder_id ?? null,
        archive_visible: it.archive_visible ?? true,
        created_at: String(it.created_at),
        updated_at: String(it.updated_at),
        signed_url: signed[i],
      }));
    } catch (e) {
      console.error("[archive list] fatal:", String(e));
      return [];
    }
  });

export const getArchiveItem = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ id: z.string().uuid(), deviceId: z.string().min(1).max(128) }).parse(d),
  )
  .handler(async ({ data }) => {
    try {
      const { data: row, error } = await supabaseAdmin
        .from("archive_items")
        .select("*")
        .eq("id", data.id)
        .eq("device_id", data.deviceId)
        .single();
      if (error || !row) {
        console.error("[archive get] db error:", error?.message);
        return null;
      }
      const item = row as ArchiveItem;
      let signedUrl: string | null = null;
      try {
        const r = await supabaseAdmin.storage
          .from("archive")
          .createSignedUrl(item.storage_path, 3600);
        signedUrl = typeof r?.data?.signedUrl === "string" ? r.data.signedUrl : null;
      } catch (e) {
        console.error("[archive get] sign url failed:", String(e));
      }
      return {
        id: String(item.id),
        device_id: String(item.device_id),
        storage_path: String(item.storage_path),
        mime: String(item.mime),
        doc_type: item.doc_type,
        title: String(item.title),
        vendor: item.vendor ?? null,
        purchase_date: item.purchase_date ?? null,
        expires_at: item.expires_at ?? null,
        amount_cents: item.amount_cents ?? null,
        summary: item.summary ?? null,
        linked_reminder_id: item.linked_reminder_id ?? null,
        archive_visible: item.archive_visible ?? true,
        created_at: String(item.created_at),
        updated_at: String(item.updated_at),
        signed_url: signedUrl,
      };
    } catch (e) {
      console.error("[archive get] fatal:", String(e));
      return null;
    }
  });

export const getArchiveItemByReminder = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        reminderId: z.string().min(1).max(128),
        deviceId: z.string().min(1).max(128),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    try {
      const { data: row, error } = await supabaseAdmin
        .from("archive_items")
        .select("*")
        .eq("device_id", data.deviceId)
        .eq("linked_reminder_id", data.reminderId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) {
        console.error("[archive byReminder] db error:", error.message);
        return null;
      }
      if (!row) return null;
      const item = row as ArchiveItem;
      let signedUrl: string | null = null;
      try {
        const r = await supabaseAdmin.storage
          .from("archive")
          .createSignedUrl(item.storage_path, 3600);
        signedUrl = typeof r?.data?.signedUrl === "string" ? r.data.signedUrl : null;
      } catch (e) {
        console.error("[archive byReminder] sign url failed:", String(e));
      }
      return {
        id: String(item.id),
        device_id: String(item.device_id),
        storage_path: String(item.storage_path),
        mime: String(item.mime),
        doc_type: item.doc_type,
        title: String(item.title),
        vendor: item.vendor ?? null,
        purchase_date: item.purchase_date ?? null,
        expires_at: item.expires_at ?? null,
        amount_cents: item.amount_cents ?? null,
        summary: item.summary ?? null,
        linked_reminder_id: item.linked_reminder_id ?? null,
        archive_visible: item.archive_visible ?? true,
        created_at: String(item.created_at),
        updated_at: String(item.updated_at),
        signed_url: signedUrl,
      };
    } catch (e) {
      console.error("[archive byReminder] fatal:", String(e));
      return null;
    }
  });

export const deleteArchiveItem = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ id: z.string().uuid(), deviceId: z.string().min(1).max(128) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { data: row } = await supabaseAdmin
      .from("archive_items")
      .select("storage_path")
      .eq("id", data.id)
      .eq("device_id", data.deviceId)
      .single();
    if (row?.storage_path) {
      await supabaseAdmin.storage
        .from("archive")
        .remove([row.storage_path])
        .catch(() => {});
    }
    const { error } = await supabaseAdmin
      .from("archive_items")
      .delete()
      .eq("id", data.id)
      .eq("device_id", data.deviceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const linkReminderToArchive = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        deviceId: z.string().min(1).max(128),
        reminderId: z.string().min(1).max(128),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { error } = await supabaseAdmin
      .from("archive_items")
      .update({ linked_reminder_id: data.reminderId })
      .eq("id", data.id)
      .eq("device_id", data.deviceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateArchiveDocType = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        deviceId: z.string().min(1).max(128),
        docType: z.enum(DOC_TYPES as [string, ...string[]]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { error } = await supabaseAdmin
      .from("archive_items")
      .update({ doc_type: data.docType })
      .eq("id", data.id)
      .eq("device_id", data.deviceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setArchiveVisibility = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        deviceId: z.string().min(1).max(128),
        visible: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { error } = await supabaseAdmin
      .from("archive_items")
      .update({ archive_visible: data.visible })
      .eq("id", data.id)
      .eq("device_id", data.deviceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
