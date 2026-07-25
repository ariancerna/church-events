import type { PaymentStatus } from "@prisma/client";
import type { Stats } from "@/lib/types";

type CountableMember = {
  paymentStatus: PaymentStatus;
  amountPaid: number;
  checkedIn?: boolean;
};

/**
 * Calcula el resumen de un conjunto de integrantes.
 * `feeAmount` es el costo por persona del evento; si es null no se puede
 * calcular el monto esperado y esas métricas quedan en null.
 */
export function computeStats(
  members: CountableMember[],
  feeAmount: number | null,
): Stats {
  let paid = 0;
  let partial = 0;
  let unpaid = 0;
  let collected = 0;
  let checkedIn = 0;

  for (const m of members) {
    if (m.paymentStatus === "PAID") paid++;
    else if (m.paymentStatus === "PARTIAL") partial++;
    else unpaid++;
    collected += m.amountPaid;
    if (m.checkedIn) checkedIn++;
  }

  const totalMembers = members.length;
  const expected = feeAmount != null ? feeAmount * totalMembers : null;

  return {
    totalMembers,
    paid,
    partial,
    unpaid,
    collected: round2(collected),
    checkedIn,
    expected: expected != null ? round2(expected) : null,
    pending: expected != null ? round2(Math.max(expected - collected, 0)) : null,
  };
}

/** Suma varios resúmenes (ej: todos los grupos de un evento). */
export function sumStats(all: Stats[]): Stats {
  const anyExpected = all.some((s) => s.expected != null);
  return {
    totalMembers: all.reduce((a, s) => a + s.totalMembers, 0),
    paid: all.reduce((a, s) => a + s.paid, 0),
    partial: all.reduce((a, s) => a + s.partial, 0),
    unpaid: all.reduce((a, s) => a + s.unpaid, 0),
    collected: round2(all.reduce((a, s) => a + s.collected, 0)),
    checkedIn: all.reduce((a, s) => a + s.checkedIn, 0),
    expected: anyExpected
      ? round2(all.reduce((a, s) => a + (s.expected ?? 0), 0))
      : null,
    pending: anyExpected
      ? round2(all.reduce((a, s) => a + (s.pending ?? 0), 0))
      : null,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
