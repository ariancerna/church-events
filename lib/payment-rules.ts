import type { PaymentStatus } from "@prisma/client";

/**
 * El monto escrito en la casilla, o null si todavía no es un monto. Vacío es
 * null y no cero: borrar la casilla para corregirla no puede registrar que esa
 * persona no ha pagado nada.
 */
export function parseAmount(text: string): number | null {
  const clean = text.trim().replace(",", ".");
  if (!clean) return null;
  const value = Number(clean);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * Con un costo por persona definido, el estado se deduce del monto: 80 de 80 es
 * Pagado, 40 es Parcial, 0 es Sin pagar. Sin costo no se puede deducir nada y
 * devuelve undefined.
 */
export function statusForAmount(
  amount: number,
  feeAmount: number | null,
): PaymentStatus | undefined {
  if (feeAmount == null || feeAmount <= 0) return undefined;
  if (amount >= feeAmount) return "PAID";
  return amount > 0 ? "PARTIAL" : "UNPAID";
}
