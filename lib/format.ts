import type { PaymentStatus } from "@prisma/client";

// Moneda de la app: Soles peruanos (PEN) -> "S/ 1,500.00"
const currencyFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(value: number | null | undefined): string {
  return currencyFormatter.format(value ?? 0);
}

/**
 * La hora de la iglesia. Va escrita aquí porque el servidor puede estar en otro
 * país (los de Vercel van en UTC) y sin esto un pago de las 8 de la noche
 * saldría con la hora, y a veces el día, equivocados.
 */
export const TIME_ZONE = "America/Lima";

/** El día en que ocurrió algo: cuándo se creó una cuenta, por ejemplo. */
export function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("es-PE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TIME_ZONE,
  }).format(new Date(date));
}

export function formatTime(date: Date | string): string {
  return new Intl.DateTimeFormat("es-PE", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  })
    .format(new Date(date))
    // Para que "10:36 p. m." no se parta en dos líneas.
    .replace(/\s/g, "\u00a0");
}

/** Fecha en formato `yyyy-MM-dd` para los <input type="date">. */
export function toDateInputValue(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  PAID: "Pagado",
  PARTIAL: "Parcial",
  UNPAID: "No pagó",
};

/** Clases de color del "chip" de estado de pago (funcionan en claro y oscuro). */
export const PAYMENT_CHIP: Record<PaymentStatus, string> = {
  PAID: "bg-emerald-500/12 text-ok ring-emerald-500/30",
  PARTIAL: "bg-amber-500/12 text-warn ring-amber-500/30",
  UNPAID: "bg-red-500/12 text-bad ring-red-500/30",
};

export function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

/** "70%" de lo que se espera juntar, o nada si el evento no tiene costo. */
export function collectedPercent({
  collected,
  expected,
}: {
  collected: number;
  expected: number | null;
}): string | null {
  return expected ? `${percent(collected, expected)}%` : null;
}
