// Persistenza robusta del flag onboarding per iOS PWA.
// Tre livelli persistenti:
//  1. localStorage (veloce, sincrono)
//  2. cookie 1 anno (utile su iOS quando Web Storage viene evictato)
//  3. IndexedDB (ridondanza per standalone PWA)
// La hydration non deve mai restituire un falso negativo già superato da markOnboarded().

// Bumped to v2 per il nuovo onboarding narrativo a 6 step.
// Le vecchie chiavi non vengono più lette: chi aveva completato v1 rivede il nuovo flow.
const PRIMARY_KEY = "miricordi.onboarded.v2";
const COMPAT_KEYS: string[] = [];
const KEYS = [PRIMARY_KEY, ...COMPAT_KEYS];
const DB_NAME = "miricordi";
const STORE = "kv";
const HYDRATION_RECHECK_MS = 350;

let cached: boolean | null = null;
let hydrationPromise: Promise<boolean> | null = null;
let writeRevision = 0;

export type StorageSource = "memory" | "localStorage" | "cookie" | "indexedDB" | "none";

export type OnboardingReadResult = {
  completed: boolean;
  source: StorageSource;
  key?: string;
  errors: string[];
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function isTruthyStoredValue(value: string | null | undefined): boolean {
  if (value == null) return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "completed";
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function logDiagnostic(event: string, data: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  // eslint-disable-next-line no-console
  console.info(`[onboarding] ${event}`, {
    ...data,
    standalone: isStandalone(),
    displayStandalone: window.matchMedia?.("(display-mode: standalone)").matches ?? false,
    iosStandalone: (window.navigator as unknown as { standalone?: boolean }).standalone === true,
    path: window.location.pathname,
  });
}

/* ---------- cookie ---------- */
function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${escapeRegex(name)}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function writeCookie(name: string, value: string) {
  if (typeof document === "undefined") return;
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString();
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; max-age=31536000; path=/; SameSite=Lax${secure}`;
}

function deleteCookie(name: string) {
  if (typeof document === "undefined") return;
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=/; SameSite=Lax${secure}`;
}

/* ---------- IndexedDB ---------- */
function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve((req.result as string) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDel(key: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function readStoredFlag(): Promise<OnboardingReadResult> {
  const errors: string[] = [];

  try {
    for (const key of KEYS) {
      if (isTruthyStoredValue(localStorage.getItem(key))) {
        return { completed: true, source: "localStorage", key, errors };
      }
    }
  } catch (error) {
    errors.push(`localStorage:${error instanceof Error ? error.name : "error"}`);
  }

  for (const key of KEYS) {
    if (isTruthyStoredValue(readCookie(key))) {
      return { completed: true, source: "cookie", key, errors };
    }
  }

  for (const key of KEYS) {
    const value = await idbGet(key);
    if (isTruthyStoredValue(value)) {
      return { completed: true, source: "indexedDB", key, errors };
    }
  }

  return { completed: false, source: "none", errors };
}

function readStoredFlagSync(): OnboardingReadResult {
  const errors: string[] = [];

  try {
    for (const key of KEYS) {
      if (isTruthyStoredValue(localStorage.getItem(key))) {
        return { completed: true, source: "localStorage", key, errors };
      }
    }
  } catch (error) {
    errors.push(`localStorage:${error instanceof Error ? error.name : "error"}`);
  }

  for (const key of KEYS) {
    if (isTruthyStoredValue(readCookie(key))) {
      return { completed: true, source: "cookie", key, errors };
    }
  }

  return { completed: false, source: "none", errors };
}

function propagateCompletedFlag() {
  try {
    for (const key of KEYS) localStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
  for (const key of KEYS) writeCookie(key, "1");
  void Promise.all(KEYS.map((key) => idbSet(key, "1")));
}

/* ---------- API ---------- */

/** Sincrono: legge memoria + localStorage + cookie. Usato solo come prima ipotesi. */
export function isOnboarded(): boolean {
  if (cached === true) return true;
  if (typeof window === "undefined") return true;
  const result = readStoredFlagSync();
  if (result.completed) {
    cached = true;
    propagateCompletedFlag();
    logDiagnostic("sync-hit", { source: result.source, key: result.key, errors: result.errors });
    return true;
  }
  return false;
}

/**
 * Hydration completa: controlla localStorage, cookie e IndexedDB.
 * In caso di falso negativo fa un secondo passaggio ritardato per iOS PWA,
 * così il redirect all'onboarding non parte prima che gli storage siano pronti.
 */
export function hydrateOnboarding(): Promise<boolean> {
  if (cached === true) return Promise.resolve(true);
  if (hydrationPromise) return hydrationPromise;

  const startedRevision = writeRevision;
  hydrationPromise = (async () => {
    if (typeof window === "undefined") {
      cached = true;
      return true;
    }

    const attempts: OnboardingReadResult[] = [];
    attempts.push(await readStoredFlag());

    if (!attempts[0].completed) {
      await delay(HYDRATION_RECHECK_MS);
      attempts.push(await readStoredFlag());
    }

    const hit = attempts.find((attempt) => attempt.completed);

    if (hit) {
      cached = true;
      propagateCompletedFlag();
      logDiagnostic("hydrated", {
        completed: true,
        source: hit.source,
        key: hit.key,
        attempts: attempts.length,
        errors: attempts.flatMap((attempt) => attempt.errors),
      });
      return true;
    }

    if (writeRevision !== startedRevision) {
      logDiagnostic("hydration-race-kept-completed", { startedRevision, writeRevision });
      return true;
    }

    cached = false;
    hydrationPromise = null;
    logDiagnostic("hydrated", {
      completed: false,
      source: "none",
      attempts: attempts.length,
      errors: attempts.flatMap((attempt) => attempt.errors),
      cookiePresent: typeof document !== "undefined" ? document.cookie.includes(PRIMARY_KEY) : false,
    });
    return false;
  })();

  return hydrationPromise;
}

/**
 * Come hydrateOnboarding(), ma conserva la sorgente reale del flag prima che
 * venga propagato tra gli storage. Serve per distinguere un completamento
 * appena scritto in localStorage da vecchi cookie/IndexedDB rimasti su iOS.
 */
export async function hydrateOnboardingStatus(): Promise<OnboardingReadResult> {
  if (typeof window === "undefined") {
    return { completed: true, source: "memory", errors: [] };
  }

  const attempts: OnboardingReadResult[] = [];
  attempts.push(await readStoredFlag());

  if (!attempts[0].completed) {
    await delay(HYDRATION_RECHECK_MS);
    attempts.push(await readStoredFlag());
  }

  const hit = attempts.find((attempt) => attempt.completed);
  if (!hit) {
    cached = false;
    return {
      completed: false,
      source: "none",
      errors: attempts.flatMap((attempt) => attempt.errors),
    };
  }

  cached = true;
  propagateCompletedFlag();
  return hit;
}

export async function markOnboarded(): Promise<void> {
  writeRevision += 1;
  cached = true;
  hydrationPromise = Promise.resolve(true);

  try {
    for (const key of KEYS) localStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
  for (const key of KEYS) writeCookie(key, "1");
  await Promise.all(KEYS.map((key) => idbSet(key, "1")));

  logDiagnostic("marked-completed", { keys: KEYS, writeRevision });
}

export function resetOnboarding(): void {
  writeRevision += 1;
  cached = false;
  hydrationPromise = null;
  try {
    for (const key of KEYS) localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  for (const key of KEYS) deleteCookie(key);
  void Promise.all(KEYS.map((key) => idbDel(key)));
  logDiagnostic("reset", { keys: KEYS, writeRevision });
}

/** True se la PWA è aperta in modalità standalone (Home Screen iOS/Android). */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const displayStandalone = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return Boolean(displayStandalone || iosStandalone);
}
