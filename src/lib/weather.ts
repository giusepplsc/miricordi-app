import { useEffect, useState } from "react";

// ── Tipi ──────────────────────────────────────────────────────────
export type WeatherMood =
  | "sunny" | "cloudy" | "partly" | "rain" | "storm" | "snow" | "fog" | "hot" | "cold";

export type WeatherSnapshot = {
  tempC: number;
  code: number;
  mood: WeatherMood;
  emoji: string;
  phrase: string;
  subPhrase?: string;
  isNight?: boolean;
  windKmh?: number;
  precipProb?: number; // 0..100
  fetchedAt: number; // ms
};

export type WeatherPermState = "unknown" | "prompted" | "granted" | "denied";

// ── Storage ───────────────────────────────────────────────────────
const PERM_KEY = "miricordi:weather:perm";
const CACHE_KEY = "miricordi:weather:cache";
const COORDS_KEY = "miricordi:weather:coords";
const CACHE_TTL_MS = 30 * 60_000; // 30 min

function readPerm(): WeatherPermState {
  if (typeof window === "undefined") return "unknown";
  const v = localStorage.getItem(PERM_KEY);
  if (v === "prompted" || v === "granted" || v === "denied") return v;
  return "unknown";
}
function writePerm(v: WeatherPermState) {
  try { localStorage.setItem(PERM_KEY, v); } catch { /* ignore */ }
}

function readCache(): WeatherSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherSnapshot;
    if (!parsed || typeof parsed.tempC !== "number") return null;
    return parsed;
  } catch { return null; }
}
function writeCache(s: WeatherSnapshot) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

function readCoords(): { lat: number; lon: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(COORDS_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    if (typeof c?.lat === "number" && typeof c?.lon === "number") return c;
    return null;
  } catch { return null; }
}
function writeCoords(lat: number, lon: number) {
  // Arrotondiamo a 1 decimale (~10km) per non memorizzare la posizione precisa
  const r = (n: number) => Math.round(n * 10) / 10;
  try { localStorage.setItem(COORDS_KEY, JSON.stringify({ lat: r(lat), lon: r(lon) })); } catch { /* ignore */ }
}

// ── Daypart ───────────────────────────────────────────────────────
export type Daypart = "morning" | "day" | "sunset" | "evening" | "night";

export function getDaypart(now: Date, isNightFromApi?: boolean): Daypart {
  const h = now.getHours();
  // Notte profonda
  if (h < 5 || h >= 23) return "night";
  // Mattina (alba → metà mattina)
  if (h < 9) return "morning";
  // Pieno giorno
  if (h < 17) return "day";
  // Tramonto
  if (h < 20) return "sunset";
  // Sera
  if (h < 23) return "evening";
  // Fallback API: se l'API dice che è notte e siamo nelle fasce limite
  if (isNightFromApi) return "night";
  return "day";
}

// ── Presentazione: combina meteo + fascia oraria ─────────────────
export type WeatherPresentation = {
  emoji: string;
  phrase: string;
  subPhrase: string;
  mood: WeatherMood;
  daypart: Daypart;
};

function basePhrasing(code: number, tempC: number): { mood: WeatherMood; emoji: string; phrase: string; subPhrase: string } {
  if (tempC <= 4)  return { mood: "cold", emoji: "❄️", phrase: "Copriti bene oggi.", subPhrase: "Aria fredda, vestiti a strati." };
  if (tempC >= 30) return { mood: "hot",  emoji: "🥵", phrase: "Oggi fa molto caldo.", subPhrase: "Bevi spesso, cerca l'ombra." };
  if (code === 0)        return { mood: "sunny",  emoji: "☀️",  phrase: tempC >= 26 ? "Oggi fa caldo." : "Bella giornata oggi.", subPhrase: tempC >= 26 ? "Sole pieno, idratati bene." : "Sole e temperature miti." };
  if (code === 1 || code === 2) return { mood: "partly", emoji: "🌤️", phrase: "Bella giornata oggi.", subPhrase: "Sole con qualche nuvola di passaggio." };
  if (code === 3)        return { mood: "cloudy", emoji: "☁️",  phrase: "Cielo nuvoloso oggi.", subPhrase: "Luce soffusa, niente pioggia." };
  if (code === 45 || code === 48) return { mood: "fog",   emoji: "🌫️", phrase: "Aria nebbiosa oggi.", subPhrase: "Occhio in strada, visibilità ridotta." };
  if (code >= 51 && code <= 57)   return { mood: "rain",  emoji: "🌦️", phrase: "Pioviggina leggera.", subPhrase: "Meglio una giacca leggera." };
  if (code >= 61 && code <= 67)   return { mood: "rain",  emoji: "☔",  phrase: "Ricordati l'ombrello oggi.", subPhrase: "Pioggia per buona parte della giornata." };
  if (code >= 71 && code <= 77)   return { mood: "snow",  emoji: "🌨️", phrase: "Sta nevicando.", subPhrase: "Vai con calma, strade bianche." };
  if (code >= 80 && code <= 82)   return { mood: "rain",  emoji: "☔",  phrase: "Possibili rovesci.", subPhrase: "Porta con te l'ombrello." };
  if (code >= 85 && code <= 86)   return { mood: "snow",  emoji: "🌨️", phrase: "Neve in arrivo.", subPhrase: "Copriti, freddo intenso." };
  if (code >= 95 && code <= 99)   return { mood: "storm", emoji: "⛈️",  phrase: "Temporale in vista.", subPhrase: "Meglio rimandare le uscite." };
  if (tempC >= 26) return { mood: "sunny", emoji: "☀️", phrase: "Oggi fa caldo.", subPhrase: "Sole pieno, idratati bene." };
  return { mood: "partly", emoji: "🌤️", phrase: "Bella giornata oggi.", subPhrase: "Sole e temperature miti." };
}

export function derivePresentation(snap: WeatherSnapshot, now: Date): WeatherPresentation {
  const daypart = getDaypart(now, snap.isNight);
  const base = basePhrasing(snap.code, snap.tempC);
  let { emoji, phrase, subPhrase } = base;
  const mood = base.mood;
  const isClearish = mood === "sunny" || mood === "partly";

  // Override emoji + frasi in base alla fascia oraria
  if (daypart === "night") {
    if (isClearish) { emoji = "🌙"; }
    if (mood === "rain")  { phrase = "Pioggia stanotte ☔"; subPhrase = "Fuori è tutto più fresco."; }
    else if (mood === "snow") { phrase = "Sta nevicando 🌙"; subPhrase = "Resta al caldo, è bianco fuori."; }
    else if (mood === "storm") { phrase = "Temporale notturno ⛈️"; subPhrase = "Resta al riparo."; }
    else if (mood === "cold")  { phrase = "Copriti bene stasera."; subPhrase = "L'aria è gelida."; }
    else if (mood === "fog")   { phrase = "Notte nebbiosa 🌫️"; subPhrase = "Fuori è tutto più silenzioso."; }
    else if (mood === "cloudy") { phrase = "Notte nuvolosa 🌙"; subPhrase = "Domani è un altro giorno."; }
    else { phrase = "Notte tranquilla 🌙"; subPhrase = "Fuori è tutto più silenzioso ✨"; }
  } else if (daypart === "evening") {
    if (mood === "rain")  { phrase = "Pioggia in serata ☔"; subPhrase = "Stasera meglio restare comodi."; }
    else if (mood === "cold") { phrase = "Copriti bene stasera."; subPhrase = "L'aria si fa fredda."; }
    else if (mood === "storm") { phrase = "Temporale stasera ⛈️"; subPhrase = "Meglio rimandare le uscite."; }
    else if (isClearish) { emoji = "🌆"; phrase = "La giornata rallenta."; subPhrase = "Goditi l'aria della sera."; }
  } else if (daypart === "sunset") {
    if (mood === "rain") { phrase = "Pioggia al tramonto ☔"; subPhrase = "Una giacca leggera basta."; }
    else if (isClearish) { emoji = "🌇"; phrase = "Il sole sta calando."; subPhrase = "Stasera prenditela con calma."; }
  } else if (daypart === "morning") {
    if (mood === "rain") { phrase = "Mattina di pioggia ☔"; subPhrase = "Porta l'ombrello uscendo."; }
    else if (mood === "cold") { phrase = "Mattino freddo ❄️"; subPhrase = "Copriti uscendo."; }
    else if (isClearish) { phrase = "Buona mattina ☀️"; subPhrase = "Sole già da subito."; }
  }
  // 'day' lascia la frase base

  return { emoji, phrase, subPhrase, mood, daypart };
}

// ── Fetch ─────────────────────────────────────────────────────────
async function fetchWeather(lat: number, lon: number): Promise<WeatherSnapshot> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day,wind_speed_10m&daily=precipitation_probability_max&timezone=auto&forecast_days=1`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("weather_fetch_failed");
  const json = await res.json();
  const tempC = Math.round(Number(json?.current?.temperature_2m));
  const code = Number(json?.current?.weather_code ?? 0);
  const isNight = Number(json?.current?.is_day ?? 1) === 0;
  const windKmh = Math.round(Number(json?.current?.wind_speed_10m ?? 0));
  const precipProb = Number(json?.daily?.precipitation_probability_max?.[0] ?? 0);
  const base = basePhrasing(code, tempC);
  return {
    tempC, code, mood: base.mood,
    emoji: base.emoji, phrase: base.phrase, subPhrase: base.subPhrase,
    isNight, windKmh, precipProb, fetchedAt: Date.now(),
  };
}

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("no_geolocation"));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      maximumAge: 10 * 60_000,
      timeout: 8_000,
    });
  });
}

// ── Hook ──────────────────────────────────────────────────────────
export type WeatherState = {
  perm: WeatherPermState;
  weather: WeatherSnapshot | null;
  loading: boolean;
  requestPermission: () => Promise<void>;
  dismiss: () => void;
};

export function useWeather(): WeatherState {
  const [perm, setPerm] = useState<WeatherPermState>(() => readPerm());
  const [weather, setWeather] = useState<WeatherSnapshot | null>(() => readCache());
  const [loading, setLoading] = useState(false);

  // Refresh automatico se cache scaduta + abbiamo coords + permesso ok
  useEffect(() => {
    if (perm !== "granted") return;
    const fresh = weather && Date.now() - weather.fetchedAt < CACHE_TTL_MS;
    if (fresh) return;
    const coords = readCoords();
    if (!coords) return;
    let cancelled = false;
    setLoading(true);
    fetchWeather(coords.lat, coords.lon)
      .then((s) => {
        if (cancelled) return;
        writeCache(s);
        setWeather(s);
      })
      .catch(() => { /* silenzioso */ })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [perm, weather]);

  const requestPermission = async () => {
    setLoading(true);
    try {
      const pos = await getPosition();
      writeCoords(pos.coords.latitude, pos.coords.longitude);
      writePerm("granted");
      setPerm("granted");
      const s = await fetchWeather(pos.coords.latitude, pos.coords.longitude);
      writeCache(s);
      setWeather(s);
    } catch {
      writePerm("denied");
      setPerm("denied");
    } finally {
      setLoading(false);
    }
  };

  const dismiss = () => {
    writePerm("prompted");
    setPerm("prompted");
  };

  return { perm, weather, loading, requestPermission, dismiss };
}

// ── Advice: micro suggerimenti contestuali ────────────────────────
export type WeatherAdvice = {
  key: "rain" | "heat" | "cold" | "wind";
  emoji: string;
  text: string;        // testo per la card in-app
  pushTitle: string;   // titolo notifica
  pushBody: string;    // corpo notifica
  prefillTitle: string;// titolo pre-compilato per il reminder
  severity: "normal" | "high"; // 'high' = candidato push
};

export function getWeatherAdvice(snap: WeatherSnapshot): WeatherAdvice | null {
  const t = snap.tempC;
  const wind = snap.windKmh ?? 0;
  const prob = snap.precipProb ?? 0;
  const isWet = snap.mood === "rain" || snap.mood === "storm";

  // Caldo intenso: priorità più alta
  if (t >= 35) {
    return {
      key: "heat",
      emoji: "🥵",
      text: "Oggi fa molto caldo, ricordati di bere acqua.",
      pushTitle: "🔥 Oggi fa molto caldo",
      pushBody: "Ricordati di bere acqua 💧",
      prefillTitle: "Bere acqua",
      severity: "high",
    };
  }
  // Freddo intenso
  if (t <= 0) {
    return {
      key: "cold",
      emoji: "❄️",
      text: "Fa molto freddo oggi, copriti bene.",
      pushTitle: "❄️ Fa freddo oggi",
      pushBody: "Copriti bene prima di uscire.",
      prefillTitle: "Vestirsi pesante",
      severity: "high",
    };
  }
  // Pioggia: solo se sta piovendo davvero ORA, oppure probabilità giornaliera
  // molto alta E il cielo non è chiaramente sereno in questo momento.
  const isClearNow = snap.mood === "sunny" || snap.mood === "partly";
  if (isWet || (prob >= 80 && !isClearNow)) {
    return {
      key: "rain",
      emoji: "☔",
      text: "Potrebbe piovere oggi, ricordati l'ombrello.",
      pushTitle: "☔ Potrebbe piovere oggi",
      pushBody: "Ricordati l'ombrello prima di uscire.",
      prefillTitle: "Prendere l'ombrello",
      severity: "high",
    };
  }
  // Vento forte
  if (wind >= 40) {
    return {
      key: "wind",
      emoji: "🌬️",
      text: "C'è molto vento oggi, attenzione fuori.",
      pushTitle: "🌬️ Vento forte oggi",
      pushBody: "Attenzione fuori, soprattutto in bici o in moto.",
      prefillTitle: "Attenzione al vento",
      severity: "normal",
    };
  }
  return null;
}
