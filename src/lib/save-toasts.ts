import { toast } from "sonner";

const PHRASES = [
  "Ora rilassati, te lo ricordo io 🌿",
  "Pensaci più tardi, ci penso io ✨",
  "Salvato. Puoi lasciarlo andare 🍃",
  "Perfetto, ci penserò io",
  "Un pensiero in meno ✨",
  "Tutto segnato, non serve ricordarlo",
  "Ci penserò io al momento giusto ⏰",
  "Fatto. Puoi stare tranquillo 🌿",
  "Promemoria salvato ✨",
  "Una cosa in meno a cui pensare",
  "Segnato 📌",
  "Te lo ricorderò al momento giusto",
  "Perfetto, ora puoi rilassarti 🍃",
  "Ci siamo, è tutto salvato ✨",
  "Promemoria aggiunto 📌",
];

let lastIndex = -1;

function pickPhrase(): string {
  if (PHRASES.length <= 1) return PHRASES[0];
  let i = Math.floor(Math.random() * PHRASES.length);
  if (i === lastIndex) i = (i + 1) % PHRASES.length;
  lastIndex = i;
  return PHRASES[i];
}

const TOAST_CLASS =
  "rounded-2xl !bg-background/85 backdrop-blur-2xl border border-border/40 shadow-[0_8px_28px_-12px_rgba(0,0,0,0.18)] !text-[14px] !font-medium tracking-tight px-4 py-3 mx-4";

export function showSaveToast() {
  if (typeof window === "undefined") return;
  toast(pickPhrase(), { duration: 3800, className: TOAST_CLASS });
}

/**
 * Toast specifico al salvataggio di un reminder: comunica all'utente
 * dove ritroverà il promemoria (Home se entro 3 giorni, altrimenti Calendario).
 */
export function showReminderSavedToast(destination: "home" | "calendar") {
  if (typeof window === "undefined") return;
  const msg =
    destination === "home"
      ? "Promemoria salvato nella Home ✨"
      : "Promemoria salvato nel Calendario 🗓️";
  toast(msg, { duration: 3800, className: TOAST_CLASS });
}

/**
 * Decide il bucket di destinazione in base alla data del reminder.
 * - entro 3 giorni (oggi incluso) → Home
 * - oltre 3 giorni o senza data → Calendario
 */
export function reminderDestination(date?: string): "home" | "calendar" {
  if (!date) return "calendar";
  const d = new Date(date + "T00:00:00");
  if (Number.isNaN(d.getTime())) return "calendar";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((d.getTime() - today.getTime()) / 86_400_000);
  return diffDays <= 3 ? "home" : "calendar";
}
