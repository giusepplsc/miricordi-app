// Persistence + helpers for the user's display name.
const KEY = "miricordi.displayName";

export function getDisplayName(): string {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(KEY) || "").trim();
  } catch {
    return "";
  }
}

export function setDisplayName(name: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = name.trim();
    if (trimmed) localStorage.setItem(KEY, trimmed);
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

const GREETINGS_WITH_NAME: Array<(n: string) => string> = [
  (n) => `Ciao, ${n} ✨`,
  (n) => `Eccoti qua, ${n} 🌿`,
  (n) => `Che bello rivederti, ${n} ☀️`,
  (n) => `Felice di rivederti, ${n}`,
  (n) => `Buongiorno, ${n} ☀️`,
  (n) => `Ci sei, ${n} ✨`,
];

const GREETINGS_NO_NAME: string[] = [
  "Ci sei ✨",
  "Eccoti qua 🌿",
  "Che bello rivederti ☀️",
  "Felice di rivederti 🌿",
  "Buongiorno ✨",
];

/** Pick a greeting; rotates per session+day so it doesn't repeat each render. */
export function pickGreeting(name: string): string {
  const trimmed = (name || "").trim();
  // Stable seed per ~hour so it changes across visits but not on every re-render.
  const seed = Math.floor(Date.now() / (1000 * 60 * 60));
  if (trimmed) {
    const fn = GREETINGS_WITH_NAME[seed % GREETINGS_WITH_NAME.length];
    return fn(trimmed);
  }
  return GREETINGS_NO_NAME[seed % GREETINGS_NO_NAME.length];
}
