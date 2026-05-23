import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Calendar, Clock, Bell, Plus, Repeat, ChevronRight, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerOverlay, DrawerPortal } from "@/components/ui/drawer";
import { PageHeader } from "@/components/page-header";
import {
  CATEGORIES,
  CATEGORY_SUGGESTIONS,
  SUGGESTION_DESCRIPTIONS,
  SUGGESTION_ICONS,
  type CategoryKey,
} from "@/lib/categories";
import { addReminder, type RepeatRule } from "@/lib/reminders-store";
import { intentFromSuggestion, type Intent } from "@/lib/intents";
import { usePushStatus } from "@/lib/push";
import { peekPrefillDate, clearPrefillDate } from "@/lib/calendar-selection";
import { NotificationPermissionSheet } from "@/components/notification-permission-sheet";
import { canShowPrompt, incrementPromptCount } from "@/lib/notification-permission-prompt";
import { clampDateNotPast, clampToFuture, todayStr } from "@/lib/date-guard";

export function CategoryScreen({ categoryKey }: { categoryKey: CategoryKey }) {
  const navigate = useNavigate();
  const c = CATEGORIES[categoryKey];
  const suggestions = CATEGORY_SUGGESTIONS[categoryKey] ?? [];
  const isCustom = suggestions.length === 0;
  const Icon = c.icon;

  const prefillDateRef = useRef<string | null>(null);
  if (prefillDateRef.current === null && typeof window !== "undefined") {
    prefillDateRef.current = peekPrefillDate();
  }
  const initialPrefillDate = prefillDateRef.current ?? "";

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(initialPrefillDate);
  const [time, setTime] = useState("");
  const [timeInputVersion, setTimeInputVersion] = useState(0);
  const [notify, setNotify] = useState("All’orario esatto");
  const [repeat, setRepeat] = useState<RepeatRule>("Mai");
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [shoppingMode, setShoppingMode] = useState(false);
  const [shoppingItems, setShoppingItems] = useState<string[]>([]);
  const [shoppingDraft, setShoppingDraft] = useState("");
  const [intent, setIntent] = useState<Intent | undefined>(undefined);
  const [note, setNote] = useState("");
  const noteRef = useRef<HTMLTextAreaElement | null>(null);
  const customInputRef = useRef<HTMLInputElement | null>(null);
  const timeInputRef = useRef<HTMLInputElement | null>(null);
  const timeRef = useRef(time);

  const REPEAT_OPTIONS: RepeatRule[] = [
    "Mai",
    "Ogni giorno",
    "Ogni settimana",
    "Ogni mese",
    "Ogni anno",
    "Personalizzato",
  ];
  const WEEKDAYS = ["L", "M", "M", "G", "V", "S", "D"];

  useEffect(() => {
    timeRef.current = time;
    if (timeInputRef.current && timeInputRef.current.value !== time) {
      timeInputRef.current.value = time;
    }
  }, [time]);

  const updateTime = (nextTime: string) => {
    if (!nextTime) {
      timeRef.current = "";
      setTime("");
      return;
    }
    const { date: d, time: t } = clampToFuture(date, nextTime);
    timeRef.current = t;
    setTime(t);
    if (d && d !== date) setDate(d);
  };

  const updateDate = (nextDate: string) => {
    const clamped = clampDateNotPast(nextDate);
    if (clamped && timeRef.current) {
      const { date: d, time: t } = clampToFuture(clamped, timeRef.current);
      setDate(d);
      if (t !== timeRef.current) {
        timeRef.current = t;
        setTime(t);
        setTimeInputVersion((v) => v + 1);
      }
    } else {
      setDate(clamped);
      if (clamped && !timeRef.current) {
        timeRef.current = "09:00";
        setTime("09:00");
        setTimeInputVersion((version) => version + 1);
      }
    }
  };

  const toggleRepeatDay = (i: number) => {
    setRepeatDays((prev) =>
      prev.includes(i) ? prev.filter((d) => d !== i) : [...prev, i].sort((a, b) => a - b),
    );
  };

  const SHOPPING_CHIPS = ["Pane", "Latte", "Acqua", "Farmaci", "Assorbenti", "Pannolini", "Regalo"];
  const SHOPPING_PREFIX = "Ricordati di comprare: ";

  const buildShoppingTitle = (items: string[]) =>
    items.length ? SHOPPING_PREFIX + items.join(", ") : "";

  const getShoppingItemsWithDraft = () => {
    const draft = shoppingDraft.trim().replace(/\s+/g, " ");
    if (!draft || shoppingItems.includes(draft)) return shoppingItems;
    return [...shoppingItems, draft];
  };

  const toggleShoppingItem = (chip: string) => {
    setShoppingItems((prev) => {
      const next = prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip];
      setTitle(buildShoppingTitle(next));
      return next;
    });
  };

  const isDocs = categoryKey === "documenti";
  const isAutoDeadline = categoryKey === "auto";
  const defaultNotify = isDocs || isAutoDeadline ? "30 giorni prima" : "All’orario esatto";

  const openSheet = (s: string) => {
    const isShopping = s === "Spesa" || s.startsWith("Ricordati di comprare");
    const isOtherDoc = s.startsWith("Altro ");
    setShoppingMode(isShopping);
    setShoppingDraft("");
    setShoppingItems([]);
    setTitle(isShopping || isOtherDoc ? "" : s);
    setDate(prefillDateRef.current ?? "");
    updateTime("");
    setTimeInputVersion((version) => version + 1);
    setNotify(defaultNotify);
    setRepeat("Mai");
    setRepeatDays([]);
    setIntent(intentFromSuggestion(s));
    setNote("");
    setOpen(true);
  };

  const hasTitle = shoppingMode ? getShoppingItemsWithDraft().length > 0 : title.trim().length > 0;
  const canSave = hasTitle && date.length > 0;

  useEffect(() => {
    if (isCustom) setOpen(true);
  }, [isCustom]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const prefill = params.get("prefill");
    if (prefill) {
      openSheet(prefill);
      const url = new URL(window.location.href);
      url.searchParams.delete("prefill");
      window.history.replaceState({}, "", url.toString());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next && isCustom) navigate({ to: "/" });
  };

  const pushStatus = usePushStatus();
  const [permSheetOpen, setPermSheetOpen] = useState(false);

  const handleSave = () => {
    if (!canSave) return;
    const finalTitle = shoppingMode
      ? buildShoppingTitle(getShoppingItemsWithDraft())
      : title.trim();
    addReminder(
      {
        title: finalTitle,
        category: categoryKey,
        intent,
        date: date || undefined,
        time: time || undefined,
        notify,
        repeat: repeat === "Mai" ? undefined : repeat,
        repeatDays: repeat === "Ogni settimana" && repeatDays.length > 0 ? repeatDays : undefined,
        note: note.trim() || undefined,
      },
      { announce: false },
    );
    clearPrefillDate();
    prefillDateRef.current = null;
    setOpen(false);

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

  return (
    <div className="pb-20 animate-slide-in-right">
      <PageHeader title={c.label} back backTo="/" />

      <div className="px-5 pt-3 space-y-6">
        <div
          className={`relative overflow-hidden rounded-[26px] ${c.soft} px-5 py-5 flex items-center gap-4`}
        >
          <div className="size-14 rounded-2xl bg-card/70 grid place-items-center shrink-0">
            <Icon className={`size-6 ${c.color}`} strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className={`text-[18px] font-semibold ${c.color}`}>{c.label}</div>
            <div className="text-[13px] text-muted-foreground mt-0.5">{c.description}</div>
          </div>
        </div>

        {!isCustom && (
          <div>
            <div className="text-xs text-muted-foreground font-medium ml-1 mb-2.5">
              Suggerimenti
            </div>
            <ul className="flex flex-col gap-3">
              {suggestions.map((s, i) => {
                const desc = SUGGESTION_DESCRIPTIONS[s] ?? "Aggiungi un promemoria";
                const SIcon = SUGGESTION_ICONS[s] ?? Plus;
                return (
                  <li
                    key={s}
                    className="animate-slide-up"
                    style={{ animationDelay: `${i * 50}ms` }}
                  >
                    <button
                      type="button"
                      onClick={() => openSheet(s)}
                      className="w-full text-left flex items-center gap-4 bg-card rounded-2xl p-4 shadow-soft tap-scale"
                    >
                      <div
                        className={`size-14 rounded-full ${c.soft} grid place-items-center shrink-0`}
                      >
                        <SIcon className={`size-5 ${c.color}`} strokeWidth={2} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[16px] font-bold leading-tight">{s}</div>
                        <div className="text-[13px] text-muted-foreground leading-snug mt-1">
                          {desc}
                        </div>
                      </div>
                      <ChevronRight className="size-5 text-muted-foreground shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <Drawer open={open} onOpenChange={handleOpenChange} shouldScaleBackground={false}>
        <DrawerPortal>
          <DrawerOverlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" />
          <DrawerContent
            className="rounded-t-[28px] border-0 bg-background px-0 shadow-2xl flex flex-col max-h-[92dvh] h-[92dvh]"
            style={{
              paddingTop: "env(safe-area-inset-top)",
              paddingBottom: "env(safe-area-inset-bottom)",
            }}
          >
            <div className="sticky top-0 z-10 bg-background px-5 pt-3 pb-3 rounded-t-[28px]">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setOpen(false)}
                  className="text-[15px] text-muted-foreground tap-scale"
                >
                  Annulla
                </button>
                <div className="text-[15px] font-semibold tracking-tight">Nuovo promemoria</div>
                <span className="w-[52px]" aria-hidden />
              </div>
              <p
                className="text-center text-muted-foreground"
                style={{ fontSize: "13px", marginTop: "4px", marginBottom: "0px" }}
              >
                Ricorda meno. Vivi meglio.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6 space-y-4">
              {shoppingMode && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {SHOPPING_CHIPS.map((chip) => {
                      const selected = shoppingItems.includes(chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => toggleShoppingItem(chip)}
                          className={`px-3.5 py-1.5 rounded-full text-[13.5px] font-medium transition-colors tap-scale ${
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-foreground"
                          }`}
                        >
                          {chip}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => customInputRef.current?.focus()}
                      className="px-3.5 py-1.5 rounded-full text-[13.5px] font-medium bg-muted text-muted-foreground tap-scale"
                    >
                      Altro da comprare…
                    </button>
                  </div>
                  <input
                    ref={customInputRef}
                    value={shoppingDraft}
                    onChange={(e) => setShoppingDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const v = shoppingDraft.trim();
                        if (v && !shoppingItems.includes(v)) {
                          const next = [...shoppingItems, v];
                          setShoppingItems(next);
                          setTitle(buildShoppingTitle(next));
                        }
                        setShoppingDraft("");
                      }
                    }}
                    placeholder="Scrivi cosa comprare…"
                    className="w-full bg-card rounded-2xl px-4 py-3 text-[15px] font-medium shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              )}

              {!shoppingMode && (
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Cosa vuoi ricordare?"
                  className="w-full bg-transparent px-1 pt-1 pb-2 text-[22px] font-semibold leading-snug tracking-tight focus:outline-none placeholder:text-foreground/35 placeholder:font-medium"
                />
              )}

              {!shoppingMode && (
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
                      ref={noteRef}
                      value={note}
                      onChange={(e) => {
                        setNote(e.target.value);
                        const el = e.currentTarget;
                        el.style.height = "auto";
                        el.style.height = Math.max(el.scrollHeight, 44) + "px";
                      }}
                      onFocus={(e) => {
                        const el = e.currentTarget;
                        window.setTimeout(() => {
                          el.scrollIntoView({ block: "center", behavior: "smooth" });
                        }, 300);
                      }}
                      rows={1}
                      placeholder="Dettagli"
                      className="w-full bg-transparent border-0 p-0 text-[14px] leading-[23px] text-foreground/85 focus:outline-none placeholder:text-foreground/45 resize-none overflow-hidden"
                      style={{ minHeight: 44 }}
                    />
                    <Pencil className="size-3 text-foreground/40 absolute bottom-2 right-3" strokeWidth={2} />
                    {/* Folded corner */}
                    <div
                      className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-[#F2DE8A]"
                      style={{ clipPath: "polygon(100% 0, 0 100%, 100% 100%)" }}
                    />
                  </div>
                </div>
              )}

              {/* Quando — card morbida senza separatori, tono caldo */}
              <div className="rounded-3xl bg-primary-soft/40 px-4 py-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-full bg-card/80 grid place-items-center shrink-0 shadow-soft">
                    <Calendar className="size-4 text-primary" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0 flex-1">
                    {date ? (
                      <div className="text-[15px] font-semibold leading-tight capitalize">
                        {new Intl.DateTimeFormat("it-IT", {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        }).format(new Date(date + "T00:00:00"))}
                        {time && <span className="text-foreground/75"> · {time}</span>}
                      </div>
                    ) : (
                      <div className="text-[13.5px] text-muted-foreground/90">
                        {isDocs ? "Quando scade?" : "Scegli quando ricordartelo"}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <label className="flex-1 flex items-center gap-2 bg-card/80 rounded-2xl px-3 py-2.5 shadow-soft focus-within:ring-2 focus-within:ring-primary/30 transition-all">
                    <Calendar className="size-4 text-muted-foreground shrink-0" strokeWidth={2} />
                    <input
                      type="date"
                      value={date}
                      min={todayStr()}
                      onChange={(e) => updateDate(e.target.value)}
                      onInput={(e) => updateDate(e.currentTarget.value)}
                      className="w-full bg-transparent text-[13.5px] font-medium focus:outline-none"
                    />
                  </label>
                  <label className="flex-1 flex items-center gap-2 bg-card/80 rounded-2xl px-3 py-2.5 shadow-soft focus-within:ring-2 focus-within:ring-primary/30 transition-all">
                    <Clock className="size-4 text-muted-foreground shrink-0" strokeWidth={2} />
                    <input
                      key={timeInputVersion}
                      ref={timeInputRef}
                      type="time"
                      value={time}
                      onChange={(e) => updateTime(e.target.value)}
                      placeholder="Ora"
                      className="w-full bg-transparent text-[13.5px] font-medium focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              {/* Ripeti & Avvisami — riga discreta, gerarchia secondaria */}
              <div className="rounded-2xl bg-card/60 px-4 py-1 divide-y divide-border/50">
                <div className="py-2">
                  <label className="w-full flex items-center gap-3">
                    <Repeat
                      className="size-3.5 text-muted-foreground/80 shrink-0"
                      strokeWidth={2}
                    />
                    <div className="text-[12.5px] text-muted-foreground flex-1">Ripeti</div>
                    <select
                      value={repeat}
                      onChange={(e) => setRepeat(e.target.value as RepeatRule)}
                      className="bg-transparent text-[13.5px] font-medium text-foreground/80 focus:outline-none appearance-none text-right"
                    >
                      {REPEAT_OPTIONS.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </label>
                  {repeat === "Ogni settimana" && (
                    <div className="mt-3 flex gap-1.5 justify-between">
                      {WEEKDAYS.map((d, i) => {
                        const active = repeatDays.includes(i);
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => toggleRepeatDay(i)}
                            className={`size-9 rounded-full text-[13px] font-semibold transition-colors tap-scale ${
                              active
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-foreground"
                            }`}
                            aria-pressed={active}
                            aria-label={d}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <label className="flex items-center gap-3 py-2">
                  <Bell className="size-3.5 text-muted-foreground/80 shrink-0" strokeWidth={2} />
                  <div className="text-[12.5px] text-muted-foreground flex-1">Avvisami</div>
                  <select
                    value={notify}
                    onChange={(e) => setNotify(e.target.value)}
                    className="bg-transparent text-[13.5px] font-medium text-foreground/80 focus:outline-none appearance-none text-right"
                  >
                    <option>All’orario esatto</option>
                    <option>10 minuti prima</option>
                    <option>1 ora prima</option>
                    <option>1 giorno prima</option>
                    <option>1 settimana prima</option>
                    <option>30 giorni prima</option>
                  </select>
                </label>
              </div>

              {canSave &&
                (() => {
                  const previewTitle = shoppingMode
                    ? buildShoppingTitle(getShoppingItemsWithDraft())
                    : title.trim();
                  if (!previewTitle) return null;
                  const d = new Date(date + "T00:00:00");
                  const whenDate = new Intl.DateTimeFormat("it-IT", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  }).format(d);
                  return (
                    <div className="rounded-2xl bg-primary-soft/60 px-4 py-3.5 flex items-start gap-3 animate-fade-in">
                      <div className="size-9 rounded-full bg-card grid place-items-center shrink-0 shadow-soft">
                        <Bell className="size-4 text-primary" strokeWidth={2.2} />
                      </div>
                      <div className="text-[13.5px] leading-snug text-foreground/90 min-w-0">
                        <div className="text-muted-foreground text-[12px] mb-0.5">
                          Ti ricorderemo:
                        </div>
                        <div className="font-semibold truncate">{previewTitle}</div>
                        <div className="text-foreground/75 capitalize">
                          {whenDate}
                          {time && <> alle {time}</>}
                        </div>
                      </div>
                    </div>
                  );
                })()}
            </div>
            <div
              className="sticky bottom-0 z-10 bg-background/95 backdrop-blur-md border-t border-border px-5 pt-3"
              style={{ paddingBottom: "max(env(safe-area-inset-bottom), 12px)" }}
            >
              <button
                onClick={handleSave}
                disabled={!canSave}
                className={`w-full rounded-2xl py-4 text-[16px] font-semibold tap-scale shadow-float transition-opacity ${
                  canSave
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground opacity-70"
                }`}
              >
                Salva promemoria
              </button>
            </div>
          </DrawerContent>
        </DrawerPortal>
      </Drawer>
      <NotificationPermissionSheet open={permSheetOpen} onOpenChange={handlePermSheetChange} />
    </div>
  );
}
