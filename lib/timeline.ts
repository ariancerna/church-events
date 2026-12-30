import { TIME_ZONE, formatDate } from "@/lib/format";

/** "Hoy", "Ayer" o la fecha, según el calendario de la iglesia. */
function dayLabel(date: string | Date, now: Date): string {
  const day = formatDate(date);
  if (day === formatDate(now)) return "Hoy";
  if (day === formatDate(new Date(now.getTime() - 86_400_000))) return "Ayer";
  const weekday = new Intl.DateTimeFormat("es-PE", {
    weekday: "long",
    timeZone: TIME_ZONE,
  }).format(new Date(date));
  return `${weekday[0].toUpperCase()}${weekday.slice(1)}, ${day}`;
}

/** Junta los movimientos seguidos de un mismo día. Deben venir ya ordenados. */
export function groupByDay<T extends { createdAt: string | Date }>(
  entries: T[],
  now: Date = new Date(),
): { label: string; entries: T[] }[] {
  const days: { label: string; entries: T[] }[] = [];
  for (const entry of entries) {
    const label = dayLabel(entry.createdAt, now);
    const last = days.at(-1);
    if (last?.label === label) last.entries.push(entry);
    else days.push({ label, entries: [entry] });
  }
  return days;
}

/** Cuánto subió o bajó un pago entre dos anotaciones. */
export function amountChange(
  previous: number | null,
  next: number | null,
): { direction: "up" | "down" | "same"; amount: number } {
  // En céntimos: con decimales, 80.1 - 80 no da 0.1 exacto.
  const cents = Math.round((next ?? 0) * 100) - Math.round((previous ?? 0) * 100);
  return {
    direction: cents > 0 ? "up" : cents < 0 ? "down" : "same",
    amount: Math.abs(cents) / 100,
  };
}
