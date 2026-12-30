import type { PaymentStatus, Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { emptyTotals, statsFromTotals, type MemberTotals } from "@/lib/stats";
import type { Stats } from "@/lib/types";

/**
 * Los totales de cada grupo, sumados por Postgres.
 *
 * Antes se traían todos los integrantes de todos los grupos para contarlos
 * aquí. Ahora la base devuelve como mucho seis filas por grupo (tres estados de
 * pago × llegó o no) y la memoria no crece con la cantidad de inscritos.
 *
 * Se agrupa por GRUPO y no por evento a propósito: lo que falta por cobrar se
 * calcula grupo a grupo y nunca baja de cero, así que lo que un grupo pagó de
 * más no tapa lo que otro debe. Sumando el evento entero saldría otro número.
 */

/** Una fila de `groupBy`: los integrantes de un grupo con igual estado y llegada. */
export type TotalsRow = {
  groupId: string;
  paymentStatus: PaymentStatus;
  checkedIn: boolean;
  _count: { _all: number };
  /** Decimal de Prisma; null si no hay filas que sumar. */
  _sum: { amountPaid: unknown };
};

/** Junta las filas de cada grupo. Los grupos sin integrantes no aparecen. */
export function foldTotals(rows: TotalsRow[]): Map<string, MemberTotals> {
  const byGroup = new Map<string, MemberTotals>();

  for (const row of rows) {
    const totals = byGroup.get(row.groupId) ?? emptyTotals();
    const count = row._count._all;

    if (row.paymentStatus === "PAID") totals.paid += count;
    else if (row.paymentStatus === "PARTIAL") totals.partial += count;
    else totals.unpaid += count;

    totals.collected += Number(row._sum.amountPaid ?? 0);
    if (row.checkedIn) totals.checkedIn += count;

    byGroup.set(row.groupId, totals);
  }

  return byGroup;
}

/** El cliente de siempre o el de una transacción en curso. */
type MemberReader = Pick<Prisma.TransactionClient, "member">;

/** Totales de todos los grupos cuyos integrantes cumplan `where`. */
export async function getTotalsByGroup(
  where: Prisma.MemberWhereInput,
  db: MemberReader = prisma,
): Promise<Map<string, MemberTotals>> {
  const rows = await db.member.groupBy({
    by: ["groupId", "paymentStatus", "checkedIn"],
    where,
    _count: { _all: true },
    _sum: { amountPaid: true },
  });
  return foldTotals(rows);
}

/**
 * El resumen de un grupo tal y como está en la base. Lo devuelven las APIs que
 * cambian integrantes: así la pantalla puede comprobar que sus números cuadran
 * con los del servidor sin volver a pedir la página entera.
 */
export async function getGroupStats(
  groupId: string,
  feeAmount: unknown,
  db: MemberReader = prisma,
): Promise<Stats> {
  const totals = await getTotalsByGroup({ groupId }, db);
  return statsFromTotals(
    totals.get(groupId),
    feeAmount == null ? null : Number(feeAmount),
  );
}
