import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Calendar, Clock, Bell, Tag, ChevronDown, ChevronRight, Pencil, Timer } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { addReminder } from "@/lib/reminders-store";
import { usePushStatus } from "@/lib/push";
import { peekPrefillDate, consumePrefillTitle } from "@/lib/calendar-selection";
import { NotificationPermissionSheet } from "@/components/notification-permission-sheet";
import { canShowPrompt, incrementPromptCount } from "@/lib/notification-permission-prompt";

export const Route = createFileRoute("/personalizzato")({
  component: QuickReminderPage,
});

type Chip = {
  key: string;
  label: string;
  soft: string;
  color: string;
};

const CHIPS: Chip[] = [
  {
    key: "appt",
    label: "Appuntamento",
    soft: "bg-cat-travel-soft",
    color: "text-cat-travel",
  },
  {
    key: "pay",
    label: "Pagamento",
    soft: "bg-cat-docs-soft",
    color: "text-cat-docs",
  },
  {
    key: "call",
    label: "Chiamare",
    soft: "bg-cat-work-soft",
    color: "text-cat-work",
  },
  {
    key: "other",
    label: "Altro",
    soft: "bg-cat-home-soft",
    color: "text-cat-home",
  },
  {
    key: "buy",
    label: "Comprare",
    soft: "bg-cat-family-soft",
    color: "text-cat-family",
  },
  {
    key: "reply",
    label: "Rispondere",
    soft: "bg-cat-kids-soft",
    color: "text-cat-kids",
  },
];

const QUICK_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 5, label: "Tra 5 min" },
  { minutes: 15, label: "Tra 15 min" },
  { minutes: 30, label: "Tra 30 min" },
  { minutes: 60, label: "Tra 1 ora" },
];

function pad(n: number) {
  return n.toString().padStart(2, "0");
}

function QuickReminderPage() {
  const navigate = useNavigate();
  const pushStatus = usePushStatus();

  const [activeChip, setActiveChip] = useState<string | null>(null);
  const [title, setTitle] = useState(() => consumePrefillTitle() ?? "");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(() => peekPrefillDate() ?? "");
  const [time, setTime] = useState("");
  const [notify, setNotify] = useState("All’orario esatto");
  const [activeQuick, setActiveQuick] = useState<number | null>(null);
  const noteRef = useRef<HTMLTextAreaElement | null>(null);
  const [permSheetOpen, setPermSheetOpen] = useState(false);

  const reminderText = title.trim() || note.trim();
  const canSave = date.trim().length > 0 && time.trim().length > 0;

  const onChip = (chip: Chip) => {
    setActiveChip(chip.key);
  };

  const updateDate = (next: string) => {
    setDate(next);
  };

  const pickQuick = (minutes: number) => {
    const target = new Date(Date.now() + minutes * 60_000);
    const d = `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
    const t = `${pad(target.getHours())}:${pad(target.getMinutes())}`;
    setDate(d);
    setTime(t);
    setNotify("All’orario esatto");
    setActiveQuick(minutes);
  };

  const handleSave = () => {
    if (!canSave) return;
    const chipLabel = CHIPS.find((c) => c.key === activeChip)?.label ?? "Promemoria";
    const finalTitle = reminderText.length > 0 ? reminderText : chipLabel;
    addReminder(
      {
        title: finalTitle,
        category: "personalizzato",
        intent: "quick",
        date,
        time,
        notify,
        note: title.trim() ? note.trim() || undefined : undefined,
      },
      { announce: false },
    );
    const promptReady =
      pushStatus.ready && pushStatus.supported && pushStatus.permission === "default";

    if (pushStatus.subscribed) {
      toast("✨ Perfetto, ti avviseremo al momento giusto.", {
        description: "Lo trovi nella tua Home.",
        duration: 2400,
      });
      navigate({ to: "/" });
    } else {
      toast("Promemoria salvato ✓", { description: "Lo trovi nella tua Home." });
      if (promptReady && canShowPrompt()) {
        incrementPromptCount();
        setTimeout(() => setPermSheetOpen(true), 450);
      } else {
        navigate({ to: "/" });
      }
    }
  };

  const handlePermSheetChange = (next: boolean) => {
    setPermSheetOpen(next);
    if (!next) navigate({ to: "/" });
  };

  const whenLabel = date
    ? new Intl.DateTimeFormat("it-IT", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date(date + "T00:00:00"))
    : null;

  const activeChipObj = CHIPS.find((c) => c.key === activeChip) ?? null;

  return (
    <div className="min-h-full flex flex-col animate-slide-in-right">
      <PageHeader title="Promemoria veloce" back backTo="/" right={<Bell className="size-5 text-foreground/80" strokeWidth={2} />} />

      <div className="flex-1 px-6 pt-1 pb-32 space-y-6">
        {/* Categoria */}
        <section className="space-y-2">
          <h2 className="text-[11.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground/75">Categoria</h2>
          <div className="relative rounded-2xl bg-primary-soft/60 px-3 py-3 flex items-center gap-3">
            <div className="size-9 rounded-full bg-card grid place-items-center shrink-0 shadow-soft">
              <Tag className="size-4 text-primary" strokeWidth={2.2} />
            </div>
            <select
              value={activeChip ?? ""}
              onChange={(e) => setActiveChip(e.target.value || null)}
              className="flex-1 bg-transparent text-[15px] focus:outline-none appearance-none pr-7 font-medium text-foreground/85"
              style={{ color: activeChipObj ? undefined : "hsl(var(--muted-foreground) / 0.7)" }}
            >
              <option value="">Consegna - Ritiro</option>
              {CHIPS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            <ChevronDown className="size-5 text-primary absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2.4} />
          </div>
        </section>

        {/* Descrizione — sticky note compatta */}
        <section className="space-y-2">
          <h2 className="text-[11.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground/75">Descrizione</h2>
          <div className="relative pt-1.5">
            {/* Tape */}
            <div
              className="absolute -top-0.5 left-4 w-8 h-2.5 bg-[#FFE27A]/70 rotate-[-6deg] z-10"
              style={{ clipPath: "polygon(6% 0, 100% 4%, 96% 100%, 0 92%)" }}
            />
            <div
              className="relative rounded-[12px] bg-[#FEF6C8] px-3.5 pt-2.5 pb-3 shadow-[0_3px_8px_-6px_rgba(180,150,40,0.25)]"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(transparent 0 20px, rgba(120,100,30,0.10) 20px 21px)",
                backgroundPosition: "0 14px",
              }}
            >
              <textarea
                ref={noteRef}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  const el = e.currentTarget;
                  el.style.height = "auto";
                  el.style.height = Math.max(el.scrollHeight, 40) + "px";
                }}
                rows={1}
                placeholder="Scrivi una breve descrizione"
                className="w-full bg-transparent border-0 p-0 text-[13.5px] leading-[20px] text-foreground/85 focus:outline-none placeholder:text-foreground/40 resize-none overflow-hidden"
                style={{ minHeight: 40 }}
              />
              <Pencil className="size-3 text-foreground/30 absolute bottom-1.5 right-2.5" strokeWidth={2} />
              {/* Folded corner */}
              <div
                className="absolute bottom-0 right-0 w-3 h-3 bg-[#F4E298]"
                style={{ clipPath: "polygon(100% 0, 0 100%, 100% 100%)" }}
              />
            </div>
          </div>
        </section>

        {/* Quando */}
        <section className="space-y-2.5">
          <h2 className="text-[11.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground/75">Quando</h2>

          {/* Quick chips */}
          <div className="grid grid-cols-4 gap-2">
            {QUICK_OPTIONS.map((opt) => {
              const active = activeQuick === opt.minutes;
              return (
                <button
                  key={opt.minutes}
                  type="button"
                  onClick={() => pickQuick(opt.minutes)}
                  className={`tap-scale rounded-full px-2 py-2 flex items-center justify-center gap-1.5 transition-all border ${
                    active
                      ? "bg-primary/10 border-primary/40"
                      : "bg-primary-soft/55 border-transparent hover:bg-primary-soft/75"
                  }`}
                >
                  <Timer className="size-3.5 text-primary" strokeWidth={2} />
                  <span className="text-[12px] font-medium text-foreground/85 leading-none">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-0.5">
            <div className="h-px flex-1 bg-foreground/10" />
            <span className="text-[11.5px] text-muted-foreground/70">oppure scegli data e ora</span>
            <div className="h-px flex-1 bg-foreground/10" />
          </div>

          <div className="space-y-2">
            <div className="rounded-2xl bg-primary-soft/60 px-3 py-2.5 flex items-center gap-3">
              <div className="size-8 rounded-full bg-card grid place-items-center shrink-0 shadow-soft">
                <Calendar className="size-4 text-primary" strokeWidth={2.2} />
              </div>
              <div className="min-w-0 flex-1 text-[14px]">
                {whenLabel ? (
                  <span className="font-semibold capitalize">
                    {whenLabel}
                    {time && <span className="text-foreground/75"> · {time}</span>}
                  </span>
                ) : (
                  <span className="text-muted-foreground/80">Scegli quando ricordartelo</span>
                )}
              </div>
            </div>
            <div className="flex gap-2.5">
              <label className="flex-1 flex items-center gap-2.5 bg-card rounded-2xl px-3.5 py-2.5 shadow-soft border border-foreground/5 focus-within:ring-2 focus-within:ring-primary/30 transition-all">
                <Calendar className="size-4 text-muted-foreground shrink-0" strokeWidth={2} />
                <input
                  type="date"
                  value={date}
                  onChange={(e) => {
                    updateDate(e.target.value);
                    setActiveQuick(null);
                  }}
                  placeholder="Data"
                  className="w-full bg-transparent text-[14px] font-medium focus:outline-none text-foreground/80"
                />
              </label>
              <label className="flex-1 flex items-center gap-2.5 bg-card rounded-2xl px-3.5 py-2.5 shadow-soft border border-foreground/5 focus-within:ring-2 focus-within:ring-primary/30 transition-all">
                <Clock className="size-4 text-muted-foreground shrink-0" strokeWidth={2} />
                <input
                  type="time"
                  value={time}
                  onChange={(e) => {
                    const nextTime = e.target.value;
                    setTime(nextTime);
                    setActiveQuick(null);
                    if (nextTime && !date) {
                      const now = new Date();
                      setDate(
                        `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
                      );
                    }
                  }}
                  placeholder="Ora"
                  className="w-full bg-transparent text-[14px] font-medium focus:outline-none text-foreground/80"
                />
              </label>
            </div>
          </div>
        </section>

        {/* Avvisami */}
        <label className="relative flex items-center gap-3 rounded-2xl bg-card px-4 py-3 shadow-soft border border-foreground/5">
          <Bell className="size-4 text-muted-foreground shrink-0" strokeWidth={2} />
          <div className="text-[14px] text-muted-foreground flex-1">Avvisami</div>
          <select
            value={notify}
            onChange={(e) => setNotify(e.target.value)}
            className="bg-transparent text-[14px] font-semibold text-foreground focus:outline-none appearance-none text-right pr-5"
          >
            <option>All’orario esatto</option>
            <option>10 minuti prima</option>
            <option>1 ora prima</option>
            <option>1 giorno prima</option>
            <option>1 settimana prima</option>
          </select>
          <ChevronRight className="size-4 text-muted-foreground absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={2} />
        </label>
      </div>

      {/* CTA fissa */}
      <div
        className="sticky inset-x-0 z-50 px-6 pt-6 pb-2 pointer-events-none"
        style={{
          bottom: "calc(64px + env(safe-area-inset-bottom))",
          background:
            "linear-gradient(to top, hsl(var(--background)) 35%, hsl(var(--background) / 0.85) 70%, hsl(var(--background) / 0) 100%)",
          backdropFilter: "blur(6px)",
          WebkitBackdropFilter: "blur(6px)",
        }}
      >
        <button
          onClick={handleSave}
          disabled={!canSave}
          className={`pointer-events-auto w-full rounded-2xl py-3 text-[15px] font-semibold tap-scale transition-all duration-300 ${
            canSave
              ? "bg-primary text-primary-foreground shadow-[0_8px_24px_-12px_color-mix(in_oklab,hsl(var(--primary))_50%,transparent)] opacity-100"
              : "bg-primary/25 text-primary-foreground/70 shadow-none opacity-55"
          }`}
        >
          Salva promemoria
        </button>
      </div>
      <NotificationPermissionSheet open={permSheetOpen} onOpenChange={handlePermSheetChange} />
    </div>
  );
}
