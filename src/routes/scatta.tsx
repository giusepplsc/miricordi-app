import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import {
  Camera,
  Upload,
  Loader2,
  ArrowLeft,
  Sparkles,
  Check,
  X,
  Pencil,
  Calendar,
  Clock,
  Bell,
  Repeat,
  Tag,
  FileText,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import {
  analyzeDocument,
  linkReminderToArchive,
  setArchiveVisibility,
  updateArchiveDocType,
  type ArchiveItem,
  type Suggestion,
} from "@/lib/archive.functions";
import { getDeviceId } from "@/lib/device-id";
import { addReminder, type RepeatRule } from "@/lib/reminders-store";
import type { Intent } from "@/lib/intents";
import { CATEGORY_LIST, type CategoryKey } from "@/lib/categories";
import {
  MACRO_CATEGORIES,
  defaultDocTypeForMacro,
  getMacro,
  macroFromDocType,
  type MacroCategory,
} from "@/lib/archive-categories";
import { clampDateNotPast, clampToFuture, todayStr } from "@/lib/date-guard";

const REPEAT_OPTIONS: RepeatRule[] = [
  "Mai",
  "Ogni giorno",
  "Ogni settimana",
  "Ogni mese",
  "Ogni anno",
];

function categoryFromMacro(macro: MacroCategory): CategoryKey {
  switch (macro) {
    case "documenti":
    case "garanzie":
      return "documenti";
    case "auto_viaggi":
      return "viaggi";
    case "salute":
      return "salute";
    case "acquisti":
      return "casa";
    case "altro":
    default:
      return "personalizzato";
  }
}

type ReminderDraft = {
  title: string;
  category: CategoryKey;
  intent?: Intent;
  date: string;
  time: string;
  notify: string;
  repeat: RepeatRule;
  note: string;
};

export const Route = createFileRoute("/scatta")({
  component: ScattaPage,
});

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function formatAmount(cents: number): string {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(cents / 100);
}

// Resize lato client a max 1600px lato lungo, JPEG q=0.85
async function resizeImage(file: File): Promise<{ base64: string; mime: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const max = 1600;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas non supportato");
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
    if (!blob) throw new Error("encode fallito");
    const buf = await blob.arrayBuffer();
    const base64 = arrayBufferToBase64(buf);
    return { base64, mime: "image/jpeg" };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function ScattaPage() {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<{ item: ArchiveItem; suggestion: Suggestion } | null>(null);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    message: string;
    reminderId?: string;
    archived?: boolean;
  } | null>(null);
  const [macroOverride, setMacroOverride] = useState<MacroCategory | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draft, setDraft] = useState<ReminderDraft | null>(null);
  const [draftArchiveDefault, setDraftArchiveDefault] = useState(false);

  const currentMacro: MacroCategory =
    macroOverride ?? (result ? macroFromDocType(result.item.doc_type) : "altro");

  const changeMacro = (next: MacroCategory) => {
    if (!result) return;
    setMacroOverride(next);
    setPickerOpen(false);
    updateArchiveDocType({
      data: {
        id: result.item.id,
        deviceId: getDeviceId(),
        docType: defaultDocTypeForMacro(next),
      },
    }).catch(() => {});
  };

  const onPick = (f: File | null) => {
    if (!f) return;
    setPendingFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    setResult(null);
    setConfirmation(null);
    setDraft(null);
    setDraftArchiveDefault(false);
    setMacroOverride(null);
    setPickerOpen(false);
  };

  const reset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPendingFile(null);
    setResult(null);
    setConfirmation(null);
    setDraft(null);
    setDraftArchiveDefault(false);
    setMacroOverride(null);
    setPickerOpen(false);
  };

  const analyze = async () => {
    if (!pendingFile) return;
    setAnalyzing(true);
    try {
      const { base64, mime } = await resizeImage(pendingFile);
      const r = await analyzeDocument({
        data: { imageBase64: base64, mime, deviceId: getDeviceId() },
      });
      setResult(r);
    } catch (e) {
      console.error(e);
      const raw = e instanceof Error ? e.message : "errore";
      const msg = raw.includes("DAILY_LIMIT")
        ? "DAILY_LIMIT"
        : raw.includes("FILE_TOO_LARGE")
          ? "FILE_TOO_LARGE"
          : raw.includes("INVALID_IMAGE")
            ? "INVALID_IMAGE"
            : raw.includes("RATE_LIMIT")
              ? "RATE_LIMIT"
              : raw.includes("PAYMENT_REQUIRED")
                ? "PAYMENT_REQUIRED"
                : raw;
      if (msg === "DAILY_LIMIT")
        toast("✨ Per oggi hai già salvato tante cose.", {
          description: "Riprova domani, con calma.",
        });
      else if (msg === "FILE_TOO_LARGE")
        toast("Immagine un po' troppo grande.", {
          description: "Prova con uno scatto più leggero.",
        });
      else if (msg === "INVALID_IMAGE")
        toast("Non riesco a leggere questo file.", {
          description: "Funziona meglio con una foto JPG o PNG.",
        });
      else if (msg === "RATE_LIMIT")
        toast("Un attimo di pausa.", { description: "Riprova tra qualche secondo." });
      else if (msg === "PAYMENT_REQUIRED")
        toast("Servizio AI in pausa per oggi.", {
          description: "L'abbiamo salvata nell'Archivio.",
        });
      else toast("Non sono riuscito ad analizzare la foto, ma l'ho salvata nell'Archivio.");
    } finally {
      setAnalyzing(false);
    }
  };

  const formatItDate = (iso?: string) => {
    if (!iso) return "";
    const months = [
      "gennaio",
      "febbraio",
      "marzo",
      "aprile",
      "maggio",
      "giugno",
      "luglio",
      "agosto",
      "settembre",
      "ottobre",
      "novembre",
      "dicembre",
    ];
    const d = new Date(iso + "T00:00:00");
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const createReminder = (alsoArchive = false, opts?: { clearDate?: boolean }) => {
    if (!result?.suggestion.reminder || !result.item) return;
    const r = result.suggestion.reminder;
    setDraftArchiveDefault(alsoArchive);
    setDraft({
      title: r.title,
      category: categoryFromMacro(currentMacro),
      intent: r.intent as Intent | undefined,
      date: opts?.clearDate ? "" : (r.date ?? ""),
      time: opts?.clearDate ? "" : (r.time ?? ""),
      notify: r.notify ?? "All’orario esatto",
      repeat: "Mai",
      note: r.note ?? "",
    });
  };

  const isPastIso = (iso?: string | null) => {
    if (!iso) return false;
    const d = new Date(iso + "T23:59:59");
    if (Number.isNaN(d.getTime())) return false;
    return d.getTime() < Date.now();
  };


  const addManualReminder = (alsoArchive = false) => {
    if (!result?.item) return;
    const r = result.suggestion.reminder;
    setDraftArchiveDefault(alsoArchive);
    setDraft({
      title: r?.title || result.item.title || "Promemoria",
      category: categoryFromMacro(currentMacro),
      intent: (r?.intent as Intent | undefined) ?? "document",
      date: r?.date ?? "",
      time: r?.time ?? "",
      notify: r?.notify ?? "All’orario esatto",
      repeat: "Mai",
      note: r?.note ?? "",
    });
  };


  const updateDraft = (patch: Partial<ReminderDraft>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  };

  const saveDraftReminder = (alsoArchive: boolean) => {
    if (!result?.item || !draft?.title.trim() || !draft.date || !draft.time) return;
    const created = addReminder({
      title: draft.title.trim(),
      category: draft.category,
      intent: draft.intent,
      date: draft.date,
      time: draft.time,
      notify: draft.notify,
      repeat: draft.repeat === "Mai" ? undefined : draft.repeat,
      note: draft.note.trim() || undefined,
    });
    if (!created) return;
    linkReminderToArchive({
      data: { id: result.item.id, deviceId: getDeviceId(), reminderId: created.id },
    }).catch(() => {});
    if (alsoArchive) {
      setArchiveVisibility({
        data: { id: result.item.id, deviceId: getDeviceId(), visible: true },
      }).catch(() => {});
    }
    setConfirmation({
      title: "Promemoria salvato",
      message: alsoArchive
        ? "Salvato nel promemoria e nell'Archivio."
        : "Il documento resta allegato al promemoria.",
      reminderId: created.id,
      archived: alsoArchive,
    });
    setTimeout(() => navigate({ to: "/" }), 700);
  };

  const saveOnly = () => {
    if (!result?.item) return;
    setArchiveVisibility({
      data: { id: result.item.id, deviceId: getDeviceId(), visible: true },
    }).catch(() => {});
    toast.success("Salvato nell'Archivio.");
    navigate({ to: "/archivio" });
  };

  return (
    <div className="min-h-dvh pb-32 bg-background">
      <header className="sticky top-0 z-10 bg-background/85 backdrop-blur-xl px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 flex items-center gap-3">
        <button
          onClick={() => navigate({ to: "/" })}
          className="size-9 rounded-full bg-muted/70 grid place-items-center"
          aria-label="Indietro"
        >
          <ArrowLeft className="size-4" strokeWidth={2.2} />
        </button>
        <div className="flex-1">
          <h1 className="text-[20px] font-bold leading-tight">Scatta e te lo ricordiamo</h1>
          <p className="text-[13px] text-muted-foreground">Una foto, e ce ne occupiamo noi.</p>
        </div>
      </header>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => onPick(e.target.files?.[0] ?? null)}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => onPick(e.target.files?.[0] ?? null)}
      />

      {!previewUrl && (
        <div className="px-5 mt-4 space-y-3">
          <button
            onClick={() => fileRef.current?.click()}
            className="w-full rounded-[24px] py-6 bg-[hsl(38_50%_94%)] tap-scale flex items-center gap-4 px-5 shadow-soft"
          >
            <span className="size-12 rounded-full bg-white/80 grid place-items-center">
              <Camera className="size-5 text-[hsl(35_60%_40%)]" strokeWidth={2.2} />
            </span>
            <div className="text-left">
              <div className="text-[17px] font-bold">Scatta una foto</div>
              <div className="text-[13px] text-muted-foreground">
                Garanzia, ticket, ricevuta, prenotazione…
              </div>
            </div>
          </button>
          <button
            onClick={() => galleryRef.current?.click()}
            className="w-full rounded-[24px] py-5 bg-card border border-border tap-scale flex items-center gap-4 px-5"
          >
            <span className="size-11 rounded-full bg-muted grid place-items-center">
              <Upload className="size-5 text-foreground/70" strokeWidth={2.2} />
            </span>
            <div className="text-left">
              <div className="text-[15px] font-semibold">Carica dalla galleria</div>
              <div className="text-[12px] text-muted-foreground">
                Funziona anche con i PDF salvati come immagine.
              </div>
            </div>
          </button>

          <div className="mt-6 text-center">
            <Link
              to="/archivio"
              className="text-[14px] text-primary font-medium underline-offset-4 hover:underline"
            >
              Vai all'Archivio
            </Link>
          </div>
        </div>
      )}

      {previewUrl && !result && (
        <div className="px-5 mt-4">
          <div className="rounded-[24px] overflow-hidden bg-card border border-border">
            <img
              src={previewUrl}
              alt="Anteprima"
              className="w-full h-auto block max-h-[55dvh] object-contain bg-black/5"
            />
          </div>
          <div className="mt-4 flex flex-col gap-2.5">
            <button
              onClick={analyze}
              disabled={analyzing}
              className="w-full py-3.5 rounded-2xl bg-primary text-primary-foreground font-semibold tap-scale flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {analyzing ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Sto leggendo…
                </>
              ) : (
                <>
                  <Sparkles className="size-4" /> Analizza
                </>
              )}
            </button>
            <button
              onClick={reset}
              disabled={analyzing}
              className="w-full py-3.5 rounded-2xl bg-muted/70 text-foreground/80 font-semibold tap-scale disabled:opacity-50"
            >
              Riprova
            </button>
          </div>
          <p className="mt-3 text-[12px] text-muted-foreground text-center">
            Riconosciamo il contenuto e ti suggeriamo un promemoria. Confermi tu prima di salvarlo.
          </p>
        </div>
      )}

      {result && !confirmation && !draft && (
        <div className="px-5 mt-4 space-y-4">
          {previewUrl && (
            <div className="rounded-[24px] overflow-hidden bg-card border border-border">
              <img
                src={previewUrl}
                alt=""
                className="w-full h-auto block max-h-[40dvh] object-contain bg-black/5"
              />
            </div>
          )}

          <div className="rounded-[24px] bg-[hsl(38_50%_95%)] px-5 py-4">
            <div className="text-[17px] font-semibold leading-snug text-foreground">
              {result.item.title}
            </div>
            <div className="mt-1 inline-flex items-center gap-1 text-[11.5px] text-foreground/45 font-medium">
              <Sparkles className="size-3" strokeWidth={2} />
              Documento riconosciuto
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5 text-[12px] text-foreground/70">
              {result.item.amount_cents !== null && (
                <span className="px-2.5 py-1 rounded-full bg-white/75 font-medium">
                  {formatAmount(result.item.amount_cents)}
                </span>
              )}
              {result.item.expires_at && (
                <span className="px-2.5 py-1 rounded-full bg-white/75 font-medium">
                  Scade {new Date(result.item.expires_at).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}
                </span>
              )}
              {result.item.vendor && (
                <span className="px-2.5 py-1 rounded-full bg-white/75">{result.item.vendor}</span>
              )}
            </div>

            <div className="mt-3 pt-3 border-t border-foreground/5 flex items-center justify-between gap-3">
              <div className="text-[13px] text-foreground/70 min-w-0 truncate">
                <span className="text-foreground/45">Categoria:</span>{" "}
                <span className="font-medium text-foreground/85">
                  {getMacro(currentMacro).emoji} {getMacro(currentMacro).label}
                </span>
              </div>
              <button
                onClick={() => setPickerOpen((v) => !v)}
                className="text-[12px] font-medium text-foreground/50 tap-scale shrink-0"
              >
                Cambia
              </button>
            </div>

            {pickerOpen && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {MACRO_CATEGORIES.map((m) => {
                  const active = m.key === currentMacro;
                  return (
                    <button
                      key={m.key}
                      onClick={() => changeMacro(m.key)}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-2xl text-left text-[13px] font-medium tap-scale border ${
                        active
                          ? "bg-white border-foreground/20 shadow-sm"
                          : "bg-white/60 border-transparent text-foreground/70"
                      }`}
                    >
                      <span className="text-[16px] leading-none">{m.emoji}</span>
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {(() => {
            const sug = result.suggestion;
            const sugDate = sug.reminder?.date;
            const past = sug.kind === "natural_deadline" && isPastIso(sugDate);
            const futurePrompt =
              sug.kind === "natural_deadline" && sugDate
                ? `Vuoi che ti ricordiamo la scadenza il ${formatItDate(sugDate)}?`
                : sug.prompt;

            if (past) {
              return (
                <div className="rounded-[24px] bg-[hsl(40_70%_95%)] border border-[hsl(40_55%_82%)]/60 p-5">
                  <div className="flex items-start gap-3">
                    <div className="size-9 rounded-full bg-white/80 grid place-items-center shrink-0 mt-0.5">
                      <span className="text-[16px] leading-none">⏳</span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold leading-snug text-foreground">
                        Questa scadenza sembra già passata.
                      </div>
                      <p className="mt-1 text-[13px] text-foreground/65 leading-snug">
                        Imposta una nuova data per il promemoria.
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      onClick={() => createReminder(false, { clearDate: true })}
                      className="w-full h-11 px-4 rounded-2xl bg-primary text-primary-foreground text-[14px] font-semibold tap-scale flex items-center justify-center gap-2"
                    >
                      <Calendar className="size-4" /> Imposta promemoria
                    </button>
                    <button
                      onClick={saveOnly}
                      className="w-full h-11 px-4 rounded-2xl bg-muted/70 text-foreground/80 text-[14px] font-semibold tap-scale flex items-center justify-center gap-2"
                    >
                      <X className="size-4" /> Solo Archivio
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div className="rounded-[24px] bg-card border border-border p-5">
                <div className="text-[15px] font-semibold leading-snug">{futurePrompt}</div>
                {sug.kind === "no_deadline" && (
                  <p className="mt-2 text-[13px] text-muted-foreground leading-snug">
                    Non ho trovato una scadenza chiara. Vuoi aggiungere tu un promemoria?
                  </p>
                )}
                <div className="mt-4 flex flex-col gap-2">
                  {sug.kind === "natural_deadline" && sug.reminder && (
                    <>
                      <button
                        onClick={() => createReminder(false)}
                        className="w-full h-11 px-4 rounded-2xl bg-primary/85 text-primary-foreground text-[14px] font-semibold tap-scale flex items-center justify-center gap-2"
                      >
                        <Check className="size-4" /> Aggiungi solo promemoria
                      </button>
                      <button
                        onClick={() => createReminder(true)}
                        className="w-full h-11 px-4 rounded-2xl bg-primary-soft text-primary text-[14px] font-semibold tap-scale flex items-center justify-center gap-2"
                      >
                        <FileText className="size-4" /> Promemoria + Archivia
                      </button>
                    </>
                  )}
                  {sug.kind === "no_deadline" && (
                    <>
                      <button
                        onClick={() => addManualReminder(false)}
                        className="w-full h-11 px-4 rounded-2xl bg-primary/85 text-primary-foreground text-[14px] font-semibold tap-scale flex items-center justify-center gap-2"
                      >
                        <Sparkles className="size-4" /> Aggiungi solo promemoria
                      </button>
                      <button
                        onClick={() => addManualReminder(true)}
                        className="w-full h-11 px-4 rounded-2xl bg-primary-soft text-primary text-[14px] font-semibold tap-scale flex items-center justify-center gap-2"
                      >
                        <FileText className="size-4" /> Promemoria + Archivia
                      </button>
                    </>
                  )}
                  <button
                    onClick={saveOnly}
                    className="w-full h-11 px-4 rounded-2xl bg-muted/70 text-foreground/80 text-[14px] font-semibold tap-scale flex items-center justify-center gap-2"
                  >
                    <X className="size-4" /> Solo Archivio
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}


      {result && draft && !confirmation && (
        <div className="px-5 mt-4 space-y-4 animate-slide-in-right">
          <div className="rounded-[24px] bg-card border border-border p-5 shadow-soft">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold">
              Configura promemoria
            </div>
            <input
              value={draft.title}
              onChange={(e) => updateDraft({ title: e.target.value })}
              placeholder="Titolo promemoria"
              className="mt-2 w-full bg-transparent text-[21px] font-bold leading-snug focus:outline-none placeholder:text-muted-foreground/70"
            />
            <div className="mt-3 flex flex-wrap gap-2 text-[12px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted/70">
                <Tag className="size-3" />{" "}
                {CATEGORY_LIST.find((c) => c.key === draft.category)?.label ?? "Personalizzato"}
              </span>
              {result.item.amount_cents !== null && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-muted/70">
                  Importo {formatAmount(result.item.amount_cents)}
                </span>
              )}
            </div>
          </div>

          {/* Quando — coerente con Promemoria veloce */}
          <section className="space-y-2.5">
            <h2 className="text-[19px] font-bold tracking-tight">Quando?</h2>
            <div className="space-y-2.5">
              <div className="rounded-2xl bg-primary-soft/60 px-3 py-3 flex items-center gap-3">
                <div className="size-9 rounded-full bg-card grid place-items-center shrink-0 shadow-soft">
                  <Calendar className="size-4 text-primary" strokeWidth={2.2} />
                </div>
                <div className="min-w-0 flex-1 text-[14.5px]">
                  {draft.date ? (
                    <span className="font-semibold capitalize">
                      {new Intl.DateTimeFormat("it-IT", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      }).format(new Date(draft.date + "T00:00:00"))}
                      {draft.time && <span className="text-foreground/75"> · {draft.time}</span>}
                    </span>
                  ) : (
                    <span className="text-muted-foreground/80">Scegli quando ricordartelo</span>
                  )}
                </div>
              </div>
              <div className="flex gap-2.5">
                <label className="flex-1 flex items-center gap-2.5 bg-card rounded-2xl px-3.5 py-3 shadow-soft border border-foreground/5 focus-within:ring-2 focus-within:ring-primary/30 transition-all">
                  <Calendar className="size-4 text-muted-foreground shrink-0" strokeWidth={2} />
                  <input
                    type="date"
                    value={draft.date}
                    min={todayStr()}
                    onChange={(e) => {
                      const nextDate = clampDateNotPast(e.target.value);
                      const { date: d, time: t } = clampToFuture(nextDate, draft.time);
                      updateDraft({ date: d, time: t });
                    }}
                    placeholder="Data"
                    className="w-full bg-transparent text-[14px] font-medium focus:outline-none text-foreground/80"
                  />
                </label>
                <label className="flex-1 flex items-center gap-2.5 bg-card rounded-2xl px-3.5 py-3 shadow-soft border border-foreground/5 focus-within:ring-2 focus-within:ring-primary/30 transition-all">
                  <Clock className="size-4 text-muted-foreground shrink-0" strokeWidth={2} />
                  <input
                    type="time"
                    value={draft.time}
                    onChange={(e) => {
                      const nextTime = e.target.value;
                      const { date: d, time: t } = clampToFuture(draft.date, nextTime);
                      updateDraft({ date: d, time: t });
                    }}
                    placeholder="Ora"
                    className="w-full bg-transparent text-[14px] font-medium focus:outline-none text-foreground/80"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Avvisami / Ripeti / Categoria — righe stile Promemoria veloce */}
          <div className="space-y-2.5">
            <label className="relative flex items-center gap-3 rounded-2xl bg-card px-4 py-3.5 shadow-soft border border-foreground/5">
              <Bell className="size-4 text-muted-foreground shrink-0" strokeWidth={2} />
              <div className="text-[14.5px] text-muted-foreground flex-1">Avvisami</div>
              <select
                value={draft.notify}
                onChange={(e) => updateDraft({ notify: e.target.value })}
                className="bg-transparent text-[14.5px] font-semibold text-foreground focus:outline-none appearance-none text-right pr-5"
              >
                <option>All’orario esatto</option>
                <option>15 minuti prima</option>
                <option>30 minuti prima</option>
                <option>1 ora prima</option>
                <option>2 ore prima</option>
                <option>1 giorno prima</option>
                <option>1 settimana prima</option>
                <option>30 giorni prima</option>
              </select>
              <ChevronRight className="size-4 text-muted-foreground absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
            </label>
            <label className="relative flex items-center gap-3 rounded-2xl bg-card px-4 py-3.5 shadow-soft border border-foreground/5">
              <Repeat className="size-4 text-muted-foreground shrink-0" strokeWidth={2} />
              <div className="text-[14.5px] text-muted-foreground flex-1">Ripeti</div>
              <select
                value={draft.repeat}
                onChange={(e) => updateDraft({ repeat: e.target.value as RepeatRule })}
                className="bg-transparent text-[14.5px] font-semibold text-foreground focus:outline-none appearance-none text-right pr-5"
              >
                {REPEAT_OPTIONS.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
              <ChevronRight className="size-4 text-muted-foreground absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
            </label>
            <label className="relative flex items-center gap-3 rounded-2xl bg-card px-4 py-3.5 shadow-soft border border-foreground/5">
              <Tag className="size-4 text-muted-foreground shrink-0" strokeWidth={2} />
              <div className="text-[14.5px] text-muted-foreground flex-1">Categoria</div>
              <select
                value={draft.category}
                onChange={(e) => updateDraft({ category: e.target.value as CategoryKey })}
                className="bg-transparent text-[14.5px] font-semibold text-foreground focus:outline-none appearance-none text-right pr-5"
              >
                {CATEGORY_LIST.map((category) => (
                  <option key={category.key} value={category.key}>
                    {category.label}
                  </option>
                ))}
              </select>
              <ChevronRight className="size-4 text-muted-foreground absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
            </label>
          </div>

          <section className="space-y-2.5">
            <h2 className="text-[19px] font-bold tracking-tight">Note</h2>
            <div className="relative pt-2">
              {/* Tape */}
              <div
                className="absolute -top-0.5 left-4 w-9 h-3 bg-[#FFE27A]/80 rotate-[-6deg] shadow-sm z-10"
                style={{ clipPath: "polygon(6% 0, 100% 4%, 96% 100%, 0 92%)" }}
              />
              <div
                className="relative rounded-[12px] bg-[#FEF3B6] px-4 pt-3 pb-5 shadow-[0_6px_14px_-8px_rgba(180,150,40,0.35)]"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(transparent 0 22px, rgba(120,100,30,0.18) 22px 23px)",
                  backgroundPosition: "0 18px",
                }}
              >
                <textarea
                  value={draft.note}
                  onChange={(e) => {
                    updateDraft({ note: e.target.value });
                    const el = e.currentTarget;
                    el.style.height = "auto";
                    el.style.height = Math.max(el.scrollHeight, 66) + "px";
                  }}
                  rows={3}
                  placeholder="Aggiungi dettagli utili…"
                  className="w-full bg-transparent border-0 p-0 text-[14px] leading-[23px] text-foreground/85 focus:outline-none placeholder:text-foreground/45 resize-none overflow-hidden"
                  style={{ minHeight: 66 }}
                />
                <Pencil className="size-3 text-foreground/40 absolute bottom-2 right-3" strokeWidth={2} />
                {/* Folded corner */}
                <div
                  className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-[#F2DE8A]"
                  style={{ clipPath: "polygon(100% 0, 0 100%, 100% 100%)" }}
                />
              </div>
            </div>
          </section>

          <div
            className="sticky bottom-0 z-20 bg-background/95 backdrop-blur-md border-t border-border pt-3 space-y-2"
            style={{ paddingBottom: "max(env(safe-area-inset-bottom), 16px)" }}
          >
            {draftArchiveDefault ? (
              <>
                <button
                  onClick={() => saveDraftReminder(true)}
                  disabled={!draft.title.trim() || !draft.date || !draft.time}
                  className={`w-full rounded-2xl py-4 text-[16px] font-semibold tap-scale shadow-float transition-opacity ${
                    draft.title.trim() && draft.date && draft.time
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground opacity-70"
                  }`}
                >
                  Salva promemoria e archivia
                </button>
                <button
                  onClick={() => saveDraftReminder(false)}
                  disabled={!draft.title.trim() || !draft.date || !draft.time}
                  className="w-full rounded-2xl py-3 text-[14px] font-semibold tap-scale bg-primary-soft text-primary disabled:opacity-50"
                >
                  Salva solo promemoria
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => saveDraftReminder(false)}
                  disabled={!draft.title.trim() || !draft.date || !draft.time}
                  className={`w-full rounded-2xl py-4 text-[16px] font-semibold tap-scale shadow-float transition-opacity ${
                    draft.title.trim() && draft.date && draft.time
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground opacity-70"
                  }`}
                >
                  Salva solo promemoria
                </button>
                <button
                  onClick={() => saveDraftReminder(true)}
                  disabled={!draft.title.trim() || !draft.date || !draft.time}
                  className="w-full rounded-2xl py-3 text-[14px] font-semibold tap-scale bg-primary-soft text-primary disabled:opacity-50"
                >
                  Promemoria + Archivia
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {confirmation && (
        <div className="px-5 mt-6 space-y-4">
          <div className="rounded-[24px] bg-[hsl(38_50%_94%)] p-6 text-center">
            <div className="size-14 rounded-full bg-white/80 grid place-items-center mx-auto">
              <Check className="size-6 text-[hsl(35_60%_40%)]" strokeWidth={2.4} />
            </div>
            <div className="mt-3 text-[18px] font-bold">{confirmation.title}</div>
            <p className="mt-1 text-[14px] text-foreground/70 leading-snug">
              {confirmation.message}
            </p>
            <p className="mt-2 text-[12px] text-foreground/50">
              {confirmation.archived
                ? "Lo trovi anche nel tuo Archivio."
                : "Il documento resta allegato al promemoria."}
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() =>
                navigate({ to: confirmation.archived ? "/archivio" : "/" })
              }
              className="flex-1 py-3 rounded-2xl bg-muted/70 text-foreground/80 font-semibold tap-scale"
            >
              {confirmation.archived ? "Vai all'Archivio" : "Vai alla Home"}
            </button>
            {confirmation.reminderId && (
              <button
                onClick={() =>
                  navigate({
                    to: "/reminder/$id",
                    params: { id: confirmation.reminderId! },
                  })
                }
                className="flex-[1.4] py-3 rounded-2xl bg-primary text-primary-foreground font-semibold tap-scale"
              >
                Apri promemoria
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
