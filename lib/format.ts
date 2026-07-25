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

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "Sin fecha";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(d);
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
  PAID: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 ring-emerald-500/30",
  PARTIAL: "bg-amber-500/12 text-amber-700 dark:text-amber-300 ring-amber-500/30",
  UNPAID: "bg-rose-500/12 text-rose-700 dark:text-rose-300 ring-rose-500/30",
};

export function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}
