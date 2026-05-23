import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useReminders } from "@/lib/reminders-store";
import { useShoppingList } from "@/lib/shopping-store";
import {
  pickSmartSuggestion,
  type SmartSuggestion as Suggestion,
} from "@/lib/smart-suggestions";
import {
  recordSuggestionAccepted,
  recordSuggestionDismissed,
  recordSuggestionShown,
  useActivity,
} from "@/lib/activity-tracker";

export function SmartSuggestion() {
  const navigate = useNavigate();
  const reminders = useReminders();
  const shopping = useShoppingList();
  // sottoscrive aggiornamenti dello stato attività (history dismiss/accept)
  useActivity();

  const suggestion: Suggestion | null = useMemo(
    () => pickSmartSuggestion(reminders, shopping),
    [reminders, shopping],
  );

  const [visible, setVisible] = useState(true);
  const [shownId, setShownId] = useState<string | null>(null);

  // Log "shown" una sola volta per id
  useEffect(() => {
    if (suggestion && suggestion.id !== shownId) {
      recordSuggestionShown(suggestion.id);
      setShownId(suggestion.id);
      setVisible(true);
    }
  }, [suggestion, shownId]);

  if (!suggestion) return null;

  const dismiss = () => {
    recordSuggestionDismissed(suggestion.id);
    setVisible(false);
  };

  const accept = () => {
    recordSuggestionAccepted(suggestion.id);
    navigate({
      to: suggestion.to,
      search: suggestion.prefill ? ({ prefill: suggestion.prefill } as never) : undefined,
    });
  };

  return (
    <section className="px-5 mb-5">
      <h2 className="text-[13px] font-semibold text-muted-foreground mb-2 ml-1 tracking-tight">
        MiRicordi consiglia
      </h2>
      <div
        key={suggestion.id}
        className={`relative flex items-center gap-3 rounded-2xl pl-4 pr-3 py-3 bg-primary-soft/60 transition-all duration-300 ${
          visible ? "animate-fade-in opacity-100" : "opacity-0 scale-[0.98] pointer-events-none"
        }`}
      >
        <div className="size-10 rounded-full bg-card grid place-items-center shrink-0 text-[18px] shadow-soft">
          <span aria-hidden>{suggestion.emoji}</span>
        </div>
        <p className="flex-1 text-[13.5px] leading-snug text-foreground/90 pr-1">
          {suggestion.text}
        </p>
        <button
          type="button"
          onClick={accept}
          className="shrink-0 px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-[12.5px] font-semibold tap-scale"
        >
          {suggestion.cta}
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Chiudi suggerimento"
          className="absolute -top-1.5 -right-1.5 size-6 rounded-full bg-card shadow-soft grid place-items-center text-muted-foreground tap-scale"
        >
          <X className="size-3.5" strokeWidth={2.4} />
        </button>
      </div>
    </section>
  );
}
