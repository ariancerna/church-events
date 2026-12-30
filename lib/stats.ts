import type { PaymentStatus } from "@prisma/client";
import type { ChartGroup, GroupSummary, Stats } from "@/lib/types";

type CountableMember = {
  paymentStatus: PaymentStatus;
  amountPaid: number;
  checkedIn?: boolean;
};

/** Lo que hay que contar de un grupo para sacar su resumen. */
export type MemberTotals = {
  paid: number;
  partial: number;
  unpaid: number;
  collected: number;
  checkedIn: number;
};

export function emptyTotals(): MemberTotals {
  return { paid: 0, partial: 0, unpaid: 0, collected: 0, checkedIn: 0 };
}

/**
 * Calcula el resumen de un conjunto de integrantes.
 * `feeAmount` es el costo por persona del evento; si es null no se puede
 * calcular el monto esperado y esas métricas quedan en null.
 */
export function computeStats(
  members: CountableMember[],
  feeAmount: number | null,
): Stats {
  const totals = emptyTotals();

  for (const m of members) {
    if (m.paymentStatus === "PAID") totals.paid++;
    else if (m.paymentStatus === "PARTIAL") totals.partial++;
    else totals.unpaid++;
    totals.collected += m.amountPaid;
    if (m.checkedIn) totals.checkedIn++;
  }

  return statsFromTotals(totals, feeAmount);
}

/**
 * El mismo resumen a partir de totales ya contados, por ejemplo por Postgres
 * (ver lib/member-totals.ts). Las fórmulas viven solo aquí, así que da igual
 * quién haya contado: el resultado es el mismo. Sin totales, el grupo está vacío.
 */
export function statsFromTotals(
  totals: MemberTotals | undefined,
  feeAmount: number | null,
): Stats {
  const { paid, partial, unpaid, collected, checkedIn } = totals ?? emptyTotals();
  const totalMembers = paid + partial + unpaid;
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

/**
 * Recorta los grupos a lo que dibujan los gráficos: todo lo que recibe un
 * componente del navegador viaja dentro de la página.
 */
export function toChartGroups(groups: GroupSummary[]): ChartGroup[] {
  return groups.map(({ name, stats }) => ({
    name,
    paid: stats.paid,
    partial: stats.partial,
    unpaid: stats.unpaid,
    collected: stats.collected,
  }));
}
