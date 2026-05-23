import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ShoppingCart, Plus, MoreHorizontal, ArrowUpDown, X, Check, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import {
  Drawer,
  DrawerContent,
  DrawerOverlay,
  DrawerPortal,
} from "@/components/ui/drawer";
import { SwipeToDelete } from "@/components/swipe-to-delete";
import {
  useShoppingList,
  setShoppingItems,
  markShoppingSaved,
  setShoppingReminder,
  type ShoppingItem,
} from "@/lib/shopping-store";
import { Bell, BellOff, Moon, Sunrise, Clock, CalendarClock } from "lucide-react";

export const Route = createFileRoute("/spesa")({
  component: ShoppingPage,
});

type Suggestion = { name: string; emoji: string };

const SUGGESTIONS: Suggestion[] = [
  { name: "Latte", emoji: "🥛" },
  { name: "Pane", emoji: "🥖" },
  { name: "Acqua", emoji: "💧" },
  { name: "Pasta", emoji: "🍝" },
  { name: "Frutta", emoji: "🍎" },
  { name: "Detersivo", emoji: "🧴" },
  { name: "Carta igienica", emoji: "🧻" },
  { name: "Assorbenti", emoji: "🩸" },
  { name: "Pannolini", emoji: "👶" },
  { name: "Dentifricio", emoji: "🪥" },
  { name: "Sapone", emoji: "🧼" },
];

const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);

function hapticTap(ms = 8) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      (navigator as Navigator).vibrate?.(ms);
    }
  } catch { /* ignore */ }
}

function ShoppingPage() {
  const navigate = useNavigate();
  const { items } = useShoppingList();
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherText, setOtherText] = useState("");
  const [saving, setSaving] = useState(false);
  const otherInputRef = useRef<HTMLInputElement | null>(null);

  // Tieni traccia degli id già visti per animare solo le nuove card
  const seenIdsRef = useRef<Set<string>>(new Set(items.map((i) => i.id)));
  useEffect(() => {
    items.forEach((i) => seenIdsRef.current.add(i.id));
  }, [items]);
  const isFresh = (id: string) => !seenIdsRef.current.has(id);

  const addItem = (name: string, emoji: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setShoppingItems([
      ...items,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: trimmed,
        emoji,
        done: false,
        createdAt: Date.now(),
      },
    ]);
    hapticTap(6);
  };

  const toggle = (id: string) => {
    hapticTap(8);
    setShoppingItems(items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)));
  };

  const remove = (id: string) => {
    hapticTap(10);
    setShoppingItems(items.filter((i) => i.id !== id));
  };

  const sorted = useMemo(() => {
    return [...items].sort((a: ShoppingItem, b: ShoppingItem) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return a.createdAt - b.createdAt;
    });
  }, [items]);

  const total = items.length;
  const todo = items.filter((i) => !i.done).length;
  const canSave = total > 0 && !saving;
  const allDone = total > 0 && todo === 0;

  const [reminderOpen, setReminderOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [customDate, setCustomDate] = useState("");
  const [customTime, setCustomTime] = useState("");

  const handleSave = () => {
    if (!canSave) return;
    hapticTap(10);
    setReminderOpen(true);
  };

  const finalizeSave = async (reminderAt: number | null) => {
    setSaving(true);
    setReminderOpen(false);
    setCustomOpen(false);
    const res = await setShoppingReminder(reminderAt);
    markShoppingSaved();
    try {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate?.(12);
      }
    } catch { /* ignore */ }

    if (reminderAt && res.ok) {
      const when = new Date(reminderAt).toLocaleString([], {
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
      const suffix = res.cloudSynced ? "" : " (solo locale)";
      toast(`Promemoria impostato 🔔 · ${when}${suffix}`, { duration: 2400 });
    } else if (reminderAt && !res.ok) {
      if (res.reason === "denied") {
        toast.error("Attiva le notifiche per ricevere il promemoria", { duration: 2800 });
      } else if (res.reason === "past") {
        toast.error("Scegli una data futura");
      } else if (res.reason === "unsupported") {
        toast.error("Notifiche non supportate su questo dispositivo");
      } else {
        toast("Spesa salvata 🛒", { duration: 1700 });
      }
    } else {
      toast("Spesa salvata 🛒", { duration: 1700 });
    }

    setTimeout(() => {
      navigate({ to: "/" });
    }, 800);
  };

  const reminderTonight = () => {
    const d = new Date();
    d.setHours(20, 0, 0, 0);
    if (d.getTime() < Date.now() + 5 * 60_000) d.setDate(d.getDate() + 1);
    return d.getTime();
  };
  const reminderTomorrowMorning = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    return d.getTime();
  };
  const reminderInOneHour = () => Date.now() + 60 * 60_000;

  const submitCustom = () => {
    if (!customDate || !customTime) return;
    const ts = new Date(`${customDate}T${customTime}:00`).getTime();
    if (Number.isNaN(ts) || ts <= Date.now()) {
      toast.error("Scegli una data futura");
      return;
    }
    finalizeSave(ts);
  };


  const submitOther = () => {
    const v = otherText.trim();
    if (!v) return;
    addItem(v, "🛒");
    setOtherText("");
    setOtherOpen(false);
  };

  return (
    <div className="animate-slide-in-right" style={{ paddingBottom: "calc(160px + env(safe-area-inset-bottom))" }}>
      <PageHeader title="Lista della spesa" back backTo="/" />

      <div className="px-5 pt-3 space-y-5">
        {/* Suggestions card */}
        <section className="rounded-[26px] bg-card/70 backdrop-blur-sm shadow-soft px-4 pt-5 pb-4">
          <h2 className="text-[18px] font-bold tracking-tight">Cosa ti serve?</h2>
          <p className="text-[13px] text-muted-foreground mt-0.5">
            Aggiungi ciò che potresti comprare
          </p>

          <div className="grid grid-cols-4 gap-2.5 mt-4">
            {SUGGESTIONS.map((s) => (
              <button
                key={s.name}
                type="button"
                onClick={() => addItem(s.name, s.emoji)}
                className="group flex flex-col items-center gap-1.5 rounded-2xl bg-background shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_12px_-8px_rgba(0,0,0,0.12)] py-3 px-1.5 spring-press"
              >
                <span className="text-[26px] leading-none" aria-hidden>
                  {s.emoji}
                </span>
                <span className="text-[11.5px] font-medium text-foreground/80 text-center leading-tight line-clamp-2">
                  {s.name}
                </span>
                <span className="mt-0.5 size-5 rounded-full grid place-items-center text-primary">
                  <Plus className="size-4" strokeWidth={2.6} />
                </span>
              </button>
            ))}

            {/* Altro card — always visible */}
            <button
              type="button"
              onClick={() => {
                setOtherOpen(true);
                setTimeout(() => otherInputRef.current?.focus(), 80);
              }}
              className="flex flex-col items-center gap-1.5 rounded-2xl bg-background shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_12px_-8px_rgba(0,0,0,0.12)] py-3 px-1.5 spring-press"
            >
              <span className="text-[22px] leading-none text-foreground/40" aria-hidden>
                <MoreHorizontal className="size-6" strokeWidth={2.4} />
              </span>
              <span className="text-[11.5px] font-medium text-foreground/80 text-center leading-tight">
                Altro
              </span>
              <span className="mt-0.5 size-5 rounded-full grid place-items-center text-primary">
                <Plus className="size-4" strokeWidth={2.6} />
              </span>
            </button>
          </div>
        </section>

        {/* Active list */}
        <section className="rounded-[26px] bg-card/70 backdrop-blur-sm shadow-soft px-4 pt-5 pb-4">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-[18px] font-bold tracking-tight">La tua lista</h2>
              <p className="text-[13px] text-muted-foreground mt-0.5">
                {total} {total === 1 ? "prodotto" : "prodotti"}
                {todo > 0 && (
                  <>
                    {" • "}
                    <span className="text-primary font-medium">{todo} da comprare</span>
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              className="flex items-center gap-1 text-[13px] text-muted-foreground tap-scale"
              aria-label="Ordina"
            >
              <ArrowUpDown className="size-4" strokeWidth={2} />
              Ordina
            </button>
          </div>

          {sorted.length === 0 ? (
            <div className="mt-6 mb-3 text-center text-[14px] text-muted-foreground/80 animate-fade-soft">
              <ShoppingCart className="size-8 mx-auto mb-2 animate-breathe" strokeWidth={1.6} />
              La tua lista è vuota.
              <br />
              Tocca un suggerimento per iniziare.
            </div>
          ) : (
            <>
              {allDone && (
                <div className="mt-3 flex items-center justify-center gap-2 rounded-2xl bg-primary-soft/70 text-primary px-3 py-2 text-[13.5px] font-semibold animate-fade-soft">
                  <Sparkles className="size-4" strokeWidth={2.4} />
                  Lista completata ✨
                </div>
              )}
              <ul className="mt-3 bg-background rounded-2xl overflow-hidden">
                {sorted.map((it, idx) => (
                  <li
                    key={it.id}
                    className={`${idx > 0 ? "border-t border-border/70" : ""} ${isFresh(it.id) ? "animate-item-in" : ""}`}
                  >
                    <SwipeToDelete onDelete={() => remove(it.id)}>
                      <button
                        type="button"
                        onClick={() => toggle(it.id)}
                        className="w-full flex items-center gap-3 px-3.5 py-3 text-left active:bg-muted/40 transition-colors"
                      >
                        <span
                          className={`size-6 rounded-full border-2 grid place-items-center transition-all duration-200 shrink-0 ${
                            it.done
                              ? "bg-primary border-primary text-primary-foreground scale-100"
                              : "border-border scale-100"
                          }`}
                          aria-hidden
                        >
                          {it.done && (
                            <svg viewBox="0 0 16 16" className="size-3.5 animate-check-pop" fill="none">
                              <path
                                d="M3 8.5l3 3 7-7"
                                stroke="currentColor"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </span>
                        <span
                          className={`text-[20px] leading-none shrink-0 transition-all duration-300 ${
                            it.done ? "opacity-60 grayscale-[35%]" : ""
                          }`}
                          aria-hidden
                        >
                          {it.emoji}
                        </span>
                        <span
                          className={`flex-1 text-[15px] transition-all duration-300 ${
                            it.done
                              ? "line-through text-muted-foreground/70"
                              : "text-foreground"
                          }`}
                        >
                          {it.name}
                        </span>
                      </button>
                    </SwipeToDelete>
                  </li>
                ))}
              </ul>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setOtherOpen(true);
              setTimeout(() => otherInputRef.current?.focus(), 80);
            }}
            className="mt-3 w-full flex items-center gap-2 px-4 py-3 rounded-2xl bg-primary/10 text-primary text-[14.5px] font-medium tap-scale"
          >
            <span className="size-6 rounded-full border-2 border-primary/60 grid place-items-center">
              <Plus className="size-3.5" strokeWidth={2.6} />
            </span>
            Aggiungi un prodotto
          </button>
        </section>
      </div>

      {/* Altro / custom item drawer */}
      <Drawer open={otherOpen} onOpenChange={setOtherOpen}>
        <DrawerPortal>
          <DrawerOverlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" />
          <DrawerContent className="rounded-t-[28px] border-0 bg-background px-5 pt-2 pb-6 shadow-2xl">
            <div className="mx-auto mt-1.5 mb-4 h-1.5 w-10 rounded-full bg-muted" />
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={() => setOtherOpen(false)}
                className="text-[15px] text-muted-foreground tap-scale"
              >
                Annulla
              </button>
              <div className="text-[15px] font-semibold tracking-tight">
                Aggiungi prodotto
              </div>
              <button
                type="button"
                onClick={submitOther}
                disabled={!otherText.trim()}
                className={`text-[15px] font-semibold tap-scale text-primary ${
                  otherText.trim() ? "opacity-100" : "opacity-40"
                }`}
              >
                Aggiungi
              </button>
            </div>
            <input
              ref={otherInputRef}
              value={otherText}
              onChange={(e) => setOtherText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submitOther();
                }
              }}
              placeholder="Es. Yogurt, Banane, Caffè…"
              className="w-full bg-card rounded-2xl px-4 py-4 text-[16px] font-medium shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/30"
              autoFocus
            />
            <p className="text-[12.5px] text-muted-foreground mt-3 px-1">
              Suggerimento: tocca per spuntare, swipe a sinistra per rimuovere.
            </p>
            <button
              type="button"
              onClick={() => setOtherOpen(false)}
              aria-label="Chiudi"
              className="mx-auto mt-5 size-10 rounded-full bg-muted/70 grid place-items-center text-foreground/60 active:scale-95 transition-transform"
            >
              <X className="size-5" strokeWidth={2.2} />
            </button>
          </DrawerContent>
        </DrawerPortal>
      </Drawer>

      {/* Reminder choice sheet — opens before final save */}
      <Drawer open={reminderOpen} onOpenChange={setReminderOpen}>
        <DrawerPortal>
          <DrawerOverlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
          <DrawerContent className="rounded-t-[28px] border-0 bg-background px-5 pt-2 pb-7 shadow-2xl">
            <div className="mx-auto mt-1.5 mb-3 h-1.5 w-10 rounded-full bg-muted" />
            <div className="text-center mb-1">
              <h3 className="text-[20px] font-bold tracking-tight">Vuoi che te lo ricordi?</h3>
              <p className="text-[13.5px] text-muted-foreground mt-1">
                Imposta un promemoria, o salva senza.
              </p>
            </div>
            <ul className="mt-4 space-y-2">
              {[
                { key: "tonight", icon: Moon, label: "Ricordamelo stasera", hint: "Oggi alle 20:00", at: reminderTonight },
                { key: "morning", icon: Sunrise, label: "Domani mattina", hint: "Domani alle 09:00", at: reminderTomorrowMorning },
                { key: "1h", icon: Clock, label: "Tra 1 ora", hint: "", at: reminderInOneHour },
              ].map(({ key, icon: Icon, label, hint, at }) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => finalizeSave(at())}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-card shadow-soft active:scale-[0.985] transition-transform text-left"
                  >
                    <span className="size-10 rounded-full bg-primary-soft text-primary grid place-items-center shrink-0">
                      <Icon className="size-5" strokeWidth={2} />
                    </span>
                    <span className="flex-1">
                      <span className="block text-[15.5px] font-semibold">{label}</span>
                      {hint && <span className="block text-[12.5px] text-muted-foreground">{hint}</span>}
                    </span>
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(Date.now() + 60 * 60_000);
                    setCustomDate(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`);
                    setCustomTime(`${pad2(d.getHours())}:${pad2(d.getMinutes())}`);
                    setReminderOpen(false);
                    setTimeout(() => setCustomOpen(true), 220);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-card shadow-soft active:scale-[0.985] transition-transform text-left"
                >
                  <span className="size-10 rounded-full bg-primary-soft text-primary grid place-items-center shrink-0">
                    <CalendarClock className="size-5" strokeWidth={2} />
                  </span>
                  <span className="flex-1">
                    <span className="block text-[15.5px] font-semibold">Scegli data e ora</span>
                    <span className="block text-[12.5px] text-muted-foreground">Personalizza il promemoria</span>
                  </span>
                </button>
              </li>
              <li className="pt-1">
                <button
                  type="button"
                  onClick={() => finalizeSave(null)}
                  className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-muted/50 active:scale-[0.985] transition-transform text-left"
                >
                  <span className="size-10 rounded-full bg-background text-muted-foreground grid place-items-center shrink-0">
                    <BellOff className="size-5" strokeWidth={2} />
                  </span>
                  <span className="block text-[15.5px] font-semibold text-muted-foreground">
                    Nessun promemoria
                  </span>
                </button>
              </li>
            </ul>
          </DrawerContent>
        </DrawerPortal>
      </Drawer>

      {/* Custom date/time sheet */}
      <Drawer open={customOpen} onOpenChange={setCustomOpen}>
        <DrawerPortal>
          <DrawerOverlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
          <DrawerContent className="rounded-t-[28px] border-0 bg-background px-5 pt-2 pb-7 shadow-2xl">
            <div className="mx-auto mt-1.5 mb-4 h-1.5 w-10 rounded-full bg-muted" />
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={() => { setCustomOpen(false); setReminderOpen(true); }}
                className="text-[15px] text-muted-foreground tap-scale"
              >
                Indietro
              </button>
              <div className="text-[15px] font-semibold tracking-tight">Quando ricordarti?</div>
              <button
                type="button"
                onClick={submitCustom}
                disabled={!customDate || !customTime}
                className={`text-[15px] font-semibold tap-scale text-primary ${
                  customDate && customTime ? "opacity-100" : "opacity-40"
                }`}
              >
                Salva
              </button>
            </div>
            <div className="space-y-3">
              <label className="block">
                <span className="text-[12.5px] font-semibold text-muted-foreground uppercase tracking-wide">Data</span>
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="mt-1 w-full bg-card rounded-2xl px-4 py-3.5 text-[16px] font-medium shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </label>
              <label className="block">
                <span className="text-[12.5px] font-semibold text-muted-foreground uppercase tracking-wide">Ora</span>
                <input
                  type="time"
                  value={customTime}
                  onChange={(e) => setCustomTime(e.target.value)}
                  className="mt-1 w-full bg-card rounded-2xl px-4 py-3.5 text-[16px] font-medium shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </label>
            </div>
          </DrawerContent>
        </DrawerPortal>
      </Drawer>

      {/* Sticky save CTA — sits above the bottom navigation */}
      <div
        className="fixed inset-x-0 z-40 px-5 pt-4 pb-3 bg-gradient-to-t from-background via-background/95 to-background/0 pointer-events-none"
        style={{ bottom: "calc(60px + env(safe-area-inset-bottom))" }}
      >
        <button
          type="button"
          onClick={handleSave}
          disabled={!canSave}
          className={`pointer-events-auto w-full h-[54px] rounded-full font-semibold text-[16px] tracking-tight flex items-center justify-center gap-2 backdrop-blur-xl spring-press ${
            canSave
              ? "bg-primary text-primary-foreground shadow-[0_10px_28px_-10px_hsl(var(--primary)/0.6)]"
              : "bg-muted text-muted-foreground/60"
          }`}
        >
          <Check className="size-5" strokeWidth={2.4} />
          Salva lista
        </button>
      </div>
    </div>
  );
}
