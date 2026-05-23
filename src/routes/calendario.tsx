import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { CATEGORIES, type CategoryKey } from "@/lib/categories";
import { useReminders, type StoredReminder } from "@/lib/reminders-store";
import { computeNextFireAt, zonedDateToUtc } from "@/lib/next-fire";
import { setCalendarSelection } from "@/lib/calendar-selection";

export const Route = createFileRoute("/calendario")({
  component: CalendarioPage,
});

const WEEKDAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const MONTHS_LONG = [
  "Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno",
  "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre",
];
const DAYS_LONG = [
  "Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato",
];

function getTz() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
}

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function reminderOccurrenceMs(r: StoredReminder, tz: string, now: Date): number | null {
  const isRecurring = r.repeat && r.repeat !== "Mai" && r.repeat !== "Personalizzato";
  if (isRecurring) {
    const next = computeNextFireAt(r, tz, now) as unknown as Date | number | null;
    if (next == null) return null;
    return next instanceof Date ? next.getTime() : Number(next);
  }
  if (!r.date) return null;
  const t = (r.time && /^\d{2}:\d{2}$/.test(r.time)) ? r.time : "09:00";
  const d = zonedDateToUtc(r.date, t, tz);
  return d ? d.getTime() : null;
}

function formatSelectedHeading(key: string): string {
  const d = new Date(key + "T00:00:00");
  if (Number.isNaN(d.getTime())) return key;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const target = new Date(d); target.setHours(0, 0, 0, 0);
  const diff = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  const base = `${DAYS_LONG[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()].toLowerCase()}`;
  if (diff === 0) return `Oggi · ${base}`;
  if (diff === 1) return `Domani · ${base}`;
  return base;
}

function CalendarioPage() {
  const stored = useReminders();

  const [cursor, setCursor] = useState<Date>(() => {
    const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d;
  });
  const [selected, setSelected] = useState<string>(() => ymd(new Date()));

  // Espone il giorno selezionato così che il FAB "+ Nuovo" possa pre-compilare la data.
  useEffect(() => {
    setCalendarSelection(selected);
    return () => setCalendarSelection(null);
  }, [selected]);

  const byDay = useMemo(() => {
    const tz = getTz();
    const now = new Date();
    const map = new Map<string, StoredReminder[]>();
    for (const r of stored) {
      if (r.completedAt) continue;
      const isRecurring = r.repeat && r.repeat !== "Mai" && r.repeat !== "Personalizzato";
      let key: string | null = null;
      if (isRecurring) {
        const occ = reminderOccurrenceMs(r, tz, now);
        if (occ != null) key = ymd(new Date(occ));
      } else if (r.date) {
        key = r.date;
      }
      if (!key) continue;
      const arr = map.get(key) ?? [];
      arr.push(r);
      map.set(key, arr);
    }
    return map;
  }, [stored]);

  const grid = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    // ISO Lun=0
    const startWd = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: Date; inMonth: boolean }> = [];
    for (let i = startWd; i > 0; i--) {
      cells.push({ date: new Date(year, month, 1 - i), inMonth: false });
    }
    for (let i = 1; i <= daysInMonth; i++) {
      cells.push({ date: new Date(year, month, i), inMonth: true });
    }
    while (cells.length < 42) {
      const last = cells[cells.length - 1].date;
      cells.push({
        date: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1),
        inMonth: false,
      });
    }
    return cells;
  }, [cursor]);

  const today = ymd(new Date());
  const selectedItems = useMemo(() => {
    const arr = byDay.get(selected) ?? [];
    return [...arr].sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99"));
  }, [byDay, selected]);

  function goPrev() { const d = new Date(cursor); d.setMonth(d.getMonth() - 1); setCursor(d); }
  function goNext() { const d = new Date(cursor); d.setMonth(d.getMonth() + 1); setCursor(d); }

  return (
    <div className="pb-32">
      <PageHeader title="Calendario" />

      <section className="px-5 mt-2 animate-fade-in">
        {/* Mese */}
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Mese precedente"
            className="size-9 rounded-full grid place-items-center tap-scale text-muted-foreground"
          >
            <ChevronLeft className="size-5" strokeWidth={2.2} />
          </button>
          <div className="text-[15px] font-semibold tracking-tight">
            {MONTHS_LONG[cursor.getMonth()]} {cursor.getFullYear()}
          </div>
          <button
            type="button"
            onClick={goNext}
            aria-label="Mese successivo"
            className="size-9 rounded-full grid place-items-center tap-scale text-muted-foreground"
          >
            <ChevronRight className="size-5" strokeWidth={2.2} />
          </button>
        </div>

        {/* Settimana */}
        <div className="grid grid-cols-7 mb-1.5">
          {WEEKDAYS.map((w) => (
            <div key={w} className="text-center text-[11px] font-medium text-muted-foreground tracking-wide">
              {w}
            </div>
          ))}
        </div>

        {/* Griglia mese */}
        <div className="grid grid-cols-7 gap-y-1">
          {grid.map((c, i) => {
            const k = ymd(c.date);
            const items = byDay.get(k);
            const hasItems = !!(items && items.length > 0);
            const isSel = k === selected;
            const isToday = k === today;
            return (
              <button
                key={i}
                type="button"
                onClick={() => setSelected(k)}
                className="aspect-square flex items-center justify-center tap-scale"
              >
                <div
                  className={[
                    "size-9 rounded-full grid place-items-center text-[14px] transition-all duration-200",
                    isSel
                      ? "bg-primary text-primary-foreground font-semibold shadow-[0_4px_14px_-4px_rgb(var(--primary)/0.5)]"
                      : isToday
                        ? "text-primary font-semibold ring-1 ring-primary/40 bg-primary/5"
                        : hasItems
                          ? c.inMonth
                            ? "text-foreground font-medium ring-1 ring-primary/25 bg-primary/[0.04]"
                            : "text-muted-foreground/60 font-normal ring-1 ring-primary/15"
                          : c.inMonth
                            ? "text-foreground font-medium"
                            : "text-muted-foreground/35 font-normal",
                  ].join(" ")}
                >
                  {c.date.getDate()}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Lista del giorno selezionato */}
      <section className="px-5 mt-7">
        <h2 className="text-[13px] font-semibold tracking-tight text-foreground/80 mb-3 ml-1">
          {formatSelectedHeading(selected)}
        </h2>

        {selectedItems.length === 0 ? (
          <div className="mt-4 flex flex-col items-center text-center px-6 animate-fade-in">
            <div className="size-14 rounded-full bg-muted grid place-items-center">
              <Inbox className="size-6 text-muted-foreground" strokeWidth={1.8} />
            </div>
            <p className="mt-3 text-[13.5px] text-muted-foreground max-w-[260px] leading-snug">
              Nessun promemoria in questo giorno.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {selectedItems.map((r, i) => {
              const cat = CATEGORIES[r.category as CategoryKey];
              const Icon = cat.icon;
              return (
                <li key={r.id} className="animate-slide-up" style={{ animationDelay: `${i * 40}ms` }}>
                  <Link
                    to="/reminder/$id"
                    params={{ id: r.id }}
                    className="flex items-center gap-3 bg-card rounded-2xl p-3 shadow-soft tap-scale"
                  >
                    <div className={`size-11 rounded-full ${cat.soft} grid place-items-center shrink-0`}>
                      <Icon className={`size-5 ${cat.color}`} strokeWidth={2} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[15px] font-semibold truncate">{r.title}</div>
                      <div className={`text-[12.5px] font-medium ${cat.color} opacity-90`}>
                        {r.time ? `Alle ${r.time}` : "Tutto il giorno"}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
