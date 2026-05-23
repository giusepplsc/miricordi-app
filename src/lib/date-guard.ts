// Helpers condivisi per impedire la selezione di date/orari nel passato.
// Stessa logica del Promemoria veloce, riusata in Scatta una foto e
// negli "Indispensabili" (CategoryScreen).

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

export function todayStr(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function nowHm(now: Date = new Date()): string {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/**
 * Se manca la data ma è stato scelto un orario, imposta oggi.
 * NON sposta più automaticamente al giorno successivo se l'orario è già
 * passato: il valore scelto dall'utente viene rispettato esattamente
 * (richiesta esplicita: nessun shift automatico).
 */
export function clampToFuture(
  date: string,
  time: string,
  now: Date = new Date(),
): { date: string; time: string } {
  if (!time) return { date, time };
  if (date) return { date, time };
  return { date: todayStr(now), time };
}

/**
 * Se l'utente sceglie una data nel passato, la rialza a oggi.
 * Da usare sul `onChange` del campo data.
 */
export function clampDateNotPast(date: string, now: Date = new Date()): string {
  if (!date) return date;
  const today = todayStr(now);
  return date < today ? today : date;
}
