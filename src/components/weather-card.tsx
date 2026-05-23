import { useEffect, useState } from "react";
import { MapPin, X } from "lucide-react";
import {
  useWeather, derivePresentation, type WeatherSnapshot, type Daypart, type WeatherMood,
} from "@/lib/weather";

export function WeatherCard() {
  const { perm, weather, loading, requestPermission, dismiss } = useWeather();
  // Ritardo di 15s prima di mostrare la card di attivazione meteo, così non
  // si sovrappone visivamente al pulsante "+" nei primi secondi di onboarding.
  const [showPrompt, setShowPrompt] = useState(false);
  useEffect(() => {
    if (perm !== "unknown") return;
    const id = window.setTimeout(() => setShowPrompt(true), 6_000);
    return () => window.clearTimeout(id);
  }, [perm]);

  if (perm === "unknown") {
    if (!showPrompt) return null;
    return (
      <div className="rounded-3xl bg-card p-5 shadow-soft animate-fade-in relative">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Ignora"
          className="absolute top-3 right-3 size-7 grid place-items-center rounded-full text-muted-foreground tap-scale"
        >
          <X className="size-4" strokeWidth={2.2} />
        </button>
        <div className="flex items-center gap-4">
          <div className="size-12 rounded-2xl bg-primary-soft grid place-items-center shrink-0 text-2xl">
            ☀️
          </div>
          <div className="flex-1 min-w-0 pr-6">
            <div className="text-[14.5px] font-semibold tracking-tight leading-snug">
              Personalizziamo la tua Home
            </div>
            <p className="text-[12.5px] text-muted-foreground mt-0.5 leading-snug">
              Con l'atmosfera del giorno, dolce e discreta.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={requestPermission}
          disabled={loading}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 h-10 rounded-full bg-primary text-primary-foreground text-[13.5px] font-semibold spring-press disabled:opacity-60"
        >
          <MapPin className="size-4" strokeWidth={2.4} />
          Attiva
        </button>
      </div>
    );
  }

  if (perm === "denied" || perm === "prompted") {
    if (weather) return <WeatherAtmosphere weather={weather} />;
    return (
      <button
        type="button"
        onClick={requestPermission}
        className="w-full text-left rounded-3xl bg-card/60 p-4 shadow-soft animate-fade-in tap-scale"
      >
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-2xl bg-primary-soft grid place-items-center shrink-0">
            <MapPin className="size-4 text-primary" strokeWidth={2.2} />
          </div>
          <div className="text-[13px] text-muted-foreground leading-snug">
            Attiva la posizione per personalizzare la Home ✨
          </div>
        </div>
      </button>
    );
  }

  if (!weather) {
    return (
      <div className="rounded-3xl bg-card p-6 shadow-soft animate-fade-in">
        <div className="flex items-center gap-4">
          <div className="size-12 rounded-2xl bg-muted/50 grid place-items-center shrink-0 animate-pulse" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-20 rounded-full bg-muted/50 animate-pulse" />
            <div className="h-3 w-36 rounded-full bg-muted/40 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  return <WeatherAtmosphere weather={weather} />;
}

// ── Palette atmosferica per (daypart, mood) ──────────────────────
function palette(daypart: Daypart, mood: WeatherMood) {
  const isClearish = mood === "sunny" || mood === "partly";
  const isWet = mood === "rain" || mood === "storm";

  // NIGHT — blu/viola eleganti
  if (daypart === "night") {
    return {
      gradient: "linear-gradient(135deg, #0f0c29 0%, #1e1b4b 45%, #4c1d95 100%)",
      glow: "radial-gradient(60% 70% at 80% 25%, rgba(167,139,250,0.38), transparent 70%)",
      stars: true,
      text: "text-white",
      sub: "text-white/65",
    };
  }

  // EVENING — blu/viola morbido con caldo residuo
  if (daypart === "evening") {
    return {
      gradient: "linear-gradient(135deg, #fde68a 0%, #f472b6 30%, #6366f1 100%)",
      glow: "radial-gradient(55% 70% at 80% 30%, rgba(244,114,182,0.4), transparent 70%)",
      stars: false,
      text: "text-white",
      sub: "text-white/75",
    };
  }

  // SUNSET — rosa/arancio/viola
  if (daypart === "sunset") {
    return {
      gradient: "linear-gradient(135deg, #fed7aa 0%, #fb923c 35%, #ec4899 75%, #8b5cf6 100%)",
      glow: "radial-gradient(55% 70% at 80% 30%, rgba(251,146,60,0.45), transparent 70%)",
      stars: false,
      text: "text-white",
      sub: "text-white/80",
    };
  }

  // MORNING / DAY — varianti per mood
  if (mood === "storm") {
    return {
      gradient: "linear-gradient(135deg, #475569 0%, #334155 50%, #1e293b 100%)",
      glow: "radial-gradient(55% 70% at 80% 30%, rgba(148,163,184,0.35), transparent 70%)",
      stars: false, text: "text-white", sub: "text-white/70",
    };
  }
  if (isWet) {
    return {
      gradient: "linear-gradient(135deg, #dbeafe 0%, #bfdbfe 50%, #c7d2fe 100%)",
      glow: "radial-gradient(60% 70% at 80% 30%, rgba(96,165,250,0.4), transparent 70%)",
      stars: false, text: "text-slate-800", sub: "text-slate-700/80",
    };
  }
  if (mood === "snow" || mood === "cold") {
    return {
      gradient: "linear-gradient(135deg, #f8fafc 0%, #e0f2fe 50%, #ddd6fe 100%)",
      glow: "radial-gradient(60% 70% at 80% 25%, rgba(255,255,255,0.7), transparent 70%)",
      stars: false, text: "text-slate-800", sub: "text-slate-600",
    };
  }
  if (mood === "cloudy" || mood === "fog") {
    return {
      gradient: "linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 50%, #cbd5e1 100%)",
      glow: "radial-gradient(60% 70% at 75% 30%, rgba(255,255,255,0.55), transparent 70%)",
      stars: false, text: "text-slate-800", sub: "text-slate-600",
    };
  }
  if (mood === "hot") {
    return {
      gradient: "linear-gradient(135deg, #fff7ed 0%, #fdba74 55%, #fb7185 100%)",
      glow: "radial-gradient(55% 70% at 85% 25%, rgba(251,146,60,0.5), transparent 70%)",
      stars: false, text: "text-amber-950", sub: "text-amber-900/70",
    };
  }
  // sunny / partly daytime
  if (daypart === "morning") {
    return {
      gradient: "linear-gradient(135deg, #fff7ed 0%, #fde68a 50%, #fbcfe8 100%)",
      glow: "radial-gradient(55% 70% at 80% 22%, rgba(251,191,36,0.45), transparent 70%)",
      stars: false, text: "text-amber-950", sub: "text-amber-900/70",
    };
  }
  return {
    gradient: isClearish
      ? "linear-gradient(135deg, #fef3c7 0%, #fde68a 45%, #bfdbfe 100%)"
      : "linear-gradient(135deg, #fef9c3 0%, #fde68a 35%, #e0e7ff 100%)",
    glow: "radial-gradient(55% 70% at 80% 25%, rgba(253,224,71,0.45), transparent 70%)",
    stars: false, text: "text-amber-950", sub: "text-amber-900/70",
  };
}

function WeatherAtmosphere({ weather }: { weather: WeatherSnapshot }) {
  // Tick ogni 60s per aggiornare daypart/frase con il passare del tempo
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const present = derivePresentation(weather, now);
  const p = palette(present.daypart, present.mood);

  return (
    <section
      key={`${present.daypart}-${present.mood}`}
      aria-label="Atmosfera del giorno"
      className="relative overflow-hidden rounded-[28px] animate-fade-in"
      style={{
        background: p.gradient,
        boxShadow: "0 8px 30px -16px rgba(15, 23, 42, 0.14)",
        filter: "saturate(0.88)",
      }}
    >
      {/* Glow lentissimo */}
      <div
        aria-hidden
        className="absolute inset-0 weather-glow pointer-events-none"
        style={{ background: p.glow }}
      />

      {/* Stelle soft solo di notte */}
      {p.stars && (
        <div aria-hidden className="absolute inset-0 pointer-events-none">
          <span className="absolute top-3 left-6 text-[10px] text-white/70 weather-twinkle" style={{ animationDelay: "0s" }}>✦</span>
          <span className="absolute top-7 left-24 text-[8px] text-white/60 weather-twinkle" style={{ animationDelay: "1.4s" }}>✧</span>
          <span className="absolute top-4 right-16 text-[9px] text-white/65 weather-twinkle" style={{ animationDelay: "2.6s" }}>✦</span>
          <span className="absolute bottom-6 right-10 text-[8px] text-white/55 weather-twinkle" style={{ animationDelay: "3.8s" }}>✧</span>
        </div>
      )}

      {/* Highlight superiore sottile */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-px pointer-events-none"
        style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.5), transparent)" }}
      />

      <div className="relative px-5 py-3.5 flex items-center gap-4">
        <div className="text-[34px] leading-none weather-float select-none opacity-95" aria-hidden>
          {present.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-1">
            <span className={`text-[22px] font-semibold tracking-tight tabular-nums leading-none ${p.text}`}>
              {weather.tempC}
            </span>
            <span className={`text-[13px] font-medium leading-none ${p.sub}`}>°</span>
          </div>
          <p className={`mt-1 text-[13px] font-semibold tracking-tight leading-snug ${p.text}`}>
            {present.phrase}
          </p>
          {present.subPhrase && (
            <p className={`text-[11.5px] mt-0.5 leading-snug ${p.sub}`}>
              {present.subPhrase}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
