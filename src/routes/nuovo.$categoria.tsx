import { createFileRoute, useNavigate, notFound, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Calendar, Clock, Bell, Plus, Check } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import {
  CATEGORIES,
  CATEGORY_SUGGESTIONS,
  type CategoryKey,
} from "@/lib/categories";
import { peekPrefillDate } from "@/lib/calendar-selection";

export const Route = createFileRoute("/nuovo/$categoria")({
  component: CategoriaSuggerimenti,
  notFoundComponent: () => (
    <div className="p-6 text-center text-muted-foreground">
      Categoria non trovata.
    </div>
  ),
});

function CategoriaSuggerimenti() {
  const { categoria } = Route.useParams();
  const navigate = useNavigate();
  const key = categoria as CategoryKey;
  const c = CATEGORIES[key];
  if (!c) throw notFound();

  const suggestions = CATEGORY_SUGGESTIONS[key] ?? [];
  const Icon = c.icon;

  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => peekPrefillDate() ?? "");
  const [time, setTime] = useState("");
  const [notify, setNotify] = useState("All’orario esatto");

  const canSave = title.trim().length > 0;

  return (
    <div className="pb-32 animate-slide-in-right">
      <PageHeader title={c.label} back />

      <div className="px-5 pt-3 space-y-6">
        {/* Hero categoria */}
        <div
          className={`relative overflow-hidden rounded-[26px] ${c.soft} px-5 py-5 flex items-center gap-4`}
        >
          <div className="size-14 rounded-2xl bg-card/70 grid place-items-center shrink-0">
            <Icon className={`size-6 ${c.color}`} strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className={`text-[18px] font-semibold ${c.color}`}>
              {c.label}
            </div>
            <div className="text-[13px] text-muted-foreground mt-0.5">
              {c.description}
            </div>
          </div>
        </div>

        {/* Suggerimenti */}
        <div>
          <div className="text-xs text-muted-foreground font-medium ml-1 mb-2.5">
            Suggerimenti
          </div>
          <div className="flex flex-col gap-2.5">
            {suggestions.map((s, i) => {
              const selected = title === s;
              return (
                <button
                  key={s}
                  onClick={() => setTitle(s)}
                  style={{ animationDelay: `${i * 40}ms` }}
                  className={`animate-slide-up rounded-[22px] pl-4 pr-3 py-3.5 flex items-center gap-4 transition-[background-color,box-shadow,transform] duration-300 active:scale-[0.985] ${
                    selected
                      ? `${c.soft} shadow-[0_10px_28px_-16px_rgb(0_0_0_/_0.10)]`
                      : "bg-card shadow-[0_1px_8px_-3px_rgb(0_0_0_/_0.04)]"
                  }`}
                >
                  <div
                    className={`size-10 rounded-xl ${c.soft} grid place-items-center shrink-0`}
                  >
                    <Plus className={`size-4 ${c.color}`} strokeWidth={2.4} />
                  </div>
                  <div className="flex-1 text-left text-[15px] font-medium">
                    {s}
                  </div>
                  {selected && (
                    <div className="size-7 rounded-full bg-primary text-primary-foreground grid place-items-center">
                      <Check className="size-4" strokeWidth={3} />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Titolo personalizzato */}
        <div>
          <label className="text-xs text-muted-foreground font-medium ml-1">
            Titolo
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Scrivi un promemoria…"
            className="mt-2 w-full bg-card rounded-2xl px-4 py-4 text-[16px] font-medium shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        {/* Dettagli */}
        <div className="bg-card rounded-2xl shadow-soft px-5 divide-y divide-border">
          <label className="w-full flex items-center gap-4 py-3.5">
            <Calendar className="size-5 text-muted-foreground shrink-0" strokeWidth={2} />
            <div className="flex-1">
              <div className="text-xs text-muted-foreground">Data</div>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="bg-transparent text-[15px] font-semibold focus:outline-none w-full"
              />
            </div>
          </label>
          <label className="w-full flex items-center gap-4 py-3.5">
            <Clock className="size-5 text-muted-foreground shrink-0" strokeWidth={2} />
            <div className="flex-1">
              <div className="text-xs text-muted-foreground">Orario</div>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="bg-transparent text-[15px] font-semibold focus:outline-none w-full"
              />
            </div>
          </label>
          <label className="w-full flex items-center gap-4 py-3.5">
            <Bell className="size-5 text-muted-foreground shrink-0" strokeWidth={2} />
            <div className="flex-1">
              <div className="text-xs text-muted-foreground">Notifica</div>
              <select
                value={notify}
                onChange={(e) => setNotify(e.target.value)}
                className="bg-transparent text-[15px] font-semibold focus:outline-none w-full appearance-none"
              >
                <option>All’orario esatto</option>
                <option>10 minuti prima</option>
                <option>1 ora prima</option>
                <option>1 giorno prima</option>
                <option>1 settimana prima</option>
              </select>
            </div>
          </label>
        </div>

        <button
          disabled={!canSave}
          onClick={() => navigate({ to: "/" })}
          className={`block w-full text-center rounded-2xl py-4 font-semibold tap-scale shadow-float transition-opacity ${
            canSave
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground opacity-70"
          }`}
        >
          Aggiungi promemoria
        </button>

        <Link
          to="/nuovo"
          search={{ cat: key, title: title || undefined }}
          className="block text-center text-sm text-muted-foreground tap-scale"
        >
          Personalizza ulteriormente
        </Link>
      </div>
    </div>
  );
}
