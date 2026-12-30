import { TIME_ZONE } from "@/lib/format";

/**
 * La fecha de un evento es un día del calendario, no un instante: el 14 de
 * agosto es el 14 en cualquier parte. Se guarda como la medianoche UTC de ese
 * día, así que hay que leerla siempre en UTC. Con la hora de Perú, que va cinco
 * horas por detrás, saldría el día anterior.
 */

const DAY_MS = 86_400_000;

export function formatEventDate(date: string | Date | null | undefined): string {
  if (!date) return "Sin fecha";
  return new Intl.DateTimeFormat("es-PE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date));
}

/** Las piezas de la ficha de calendario: "14" y "ago". */
export function eventDay(date: string): { day: string; month: string } {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("es-PE", { ...options, timeZone: "UTC" }).format(
      new Date(date),
    );
  return {
    day: part({ day: "numeric" }),
    month: part({ month: "short" }).toLowerCase().replace(".", "").slice(0, 3),
  };
}

/** Qué día es hoy en la iglesia, en el mismo formato en que se guardan. */
export function todayAtChurch(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return Date.parse(`${parts}T00:00:00Z`);
}

/** Días que faltan (negativo si ya pasó), o null si el evento no tiene fecha. */
export function daysUntil(
  date: string | null,
  today: number = todayAtChurch(),
): number | null {
  if (!date) return null;
  return Math.round((Date.parse(date) - today) / DAY_MS);
}

/** "Faltan 12 días", "Es mañana"… o null si ya pasó o no tiene fecha. */
export function countdown(
  date: string | null,
  today: number = todayAtChurch(),
): string | null {
  const days = daysUntil(date, today);
  if (days === null || days < 0) return null;
  if (days === 0) return "Es hoy";
  if (days === 1) return "Es mañana";
  return `Faltan ${days} días`;
}

/**
 * Ordena los eventos para el inicio: el más cercano, los que vienen después y
 * los que ya pasaron. Los que no tienen fecha van con los que vienen, al final:
 * suelen ser grupos o colectas que siguen abiertos.
 */
export function splitEvents<T extends { date: string | null; isArchived: boolean }>(
  events: T[],
  today: number = todayAtChurch(),
): { next: T | null; upcoming: T[]; past: T[] } {
  const isPast = (e: T) => e.isArchived || (daysUntil(e.date, today) ?? 0) < 0;
  const at = (e: T) => (e.date ? Date.parse(e.date) : Infinity);

  const coming = events.filter((e) => !isPast(e)).sort((a, b) => at(a) - at(b) || 0);
  const past = events.filter(isPast).sort((a, b) => at(b) - at(a) || 0);
  const next = coming[0]?.date ? coming[0] : null;

  return { next, upcoming: next ? coming.slice(1) : coming, past };
}
