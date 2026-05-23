import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { X, Plus } from "lucide-react";
import { useWeather, getWeatherAdvice, type WeatherAdvice as Advice } from "@/lib/weather";
import { stagePrefillDate, stagePrefillTitle } from "@/lib/calendar-selection";
import { sendWeatherAdvicePush } from "@/lib/push.functions";
import { getDeviceId } from "@/lib/device-id";
import { usePushStatus } from "@/lib/push";

const SHOWN_KEY = "miricordi:weather-advice:shown";   // YYYY-MM-DD:key — banner mostrato già oggi
const DISMISSED_KEY = "miricordi:weather-advice:dismissed"; // YYYY-MM-DD:key — utente ha chiuso oggi
const PUSH_KEY = "miricordi:weather-advice:push";     // YYYY-MM-DD — push già inviata oggi

function ymd(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isDismissedToday(key: string) {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(DISMISSED_KEY) === `${ymd()}:${key}`;
}

function markDismissed(key: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(DISMISSED_KEY, `${ymd()}:${key}`);
}

export function WeatherAdvice() {
  const { weather, perm } = useWeather();
  const pushStatus = usePushStatus();
  const advice: Advice | null = weather ? getWeatherAdvice(weather) : null;
  const [hidden, setHidden] = useState(false);

  // Push intelligente: max 1 al giorno, solo se severity=high e push attive.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (perm !== "granted") return;
    if (!advice || advice.severity !== "high") return;
    if (!pushStatus.subscribed) return;

    const today = ymd();
    if (localStorage.getItem(PUSH_KEY) === today) return;
    // Marca subito per evitare doppio invio in caso di re-render rapido.
    localStorage.setItem(PUSH_KEY, today);

    const deviceId = getDeviceId();
    sendWeatherAdvicePush({
      data: {
        deviceId,
        key: advice.key,
        title: advice.pushTitle,
        body: advice.pushBody,
      },
    }).catch(() => {
      // In caso di errore, riapri la finestra per oggi
      localStorage.removeItem(PUSH_KEY);
    });
  }, [advice, perm, pushStatus]);

  useEffect(() => {
    if (!advice) return;
    if (typeof window !== "undefined") {
      localStorage.setItem(SHOWN_KEY, `${ymd()}:${advice.key}`);
    }
  }, [advice]);

  // Auto-hide dopo 15s ad ogni accesso. Se l'utente ha già chiuso con X
  // oggi, il banner non viene mostrato affatto (vedi isDismissedToday sotto).
  useEffect(() => {
    if (!advice) return;
    if (hidden) return;
    const id = window.setTimeout(() => setHidden(true), 15_000);
    return () => window.clearTimeout(id);
  }, [advice, hidden]);


  if (!advice) return null;
  if (hidden || isDismissedToday(advice.key)) return null;

  const onAdd = () => {
    stagePrefillDate(ymd());
    stagePrefillTitle(advice.prefillTitle);
  };

  const onDismiss = () => {
    markDismissed(advice.key);
    setHidden(true);
  };

  return (
    <div className="rounded-2xl bg-card/90 backdrop-blur p-3.5 shadow-soft animate-fade-in relative">
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Ignora"
        className="absolute top-2 right-2 size-7 grid place-items-center rounded-full text-muted-foreground/70 tap-scale"
      >
        <X className="size-3.5" strokeWidth={2.2} />
      </button>
      <div className="flex items-center gap-3 pr-7">
        <div className="size-10 rounded-2xl bg-primary-soft grid place-items-center shrink-0 text-[20px] leading-none">
          {advice.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13.5px] font-medium text-foreground/90 leading-snug">
            {advice.text}
          </p>
        </div>
      </div>
      <Link
        to="/personalizzato"
        onClick={onAdd}
        className="mt-3 inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-primary-soft text-primary text-[12.5px] font-semibold spring-press"
      >
        <Plus className="size-3.5" strokeWidth={2.6} />
        Aggiungi promemoria
      </Link>
    </div>
  );
}
