import "server-only";
import type { PaymentStatus, Prisma } from "@prisma/client";

import type { SessionUser } from "@/lib/guards";

/**
 * Bitácora de movimientos de dinero.
 *
 * Por qué existe: la app maneja plata de la gente. Sin esto, si mañana falta un
 * monto no hay forma de saber quién marcó a quién como pagado ni cuándo. Cada
 * cambio de `amountPaid` o `paymentStatus`, y cada integrante eliminado, dejan
 * una línea que nadie puede editar ni borrar desde la interfaz.
 *
 * Solo el administrador puede leerla (ver `canViewPaymentLog`).
 */

export type PaymentSnapshot = {
  status: PaymentStatus;
  amount: number;
};

type MemberContext = {
  id: string;
  name: string;
  groupId: string;
  groupName: string;
  eventId: string;
  eventName: string;
};

/** ¿El cambio toca el dinero? Renombrar o corregir un teléfono no se registra. */
export function isPaymentChange(
  before: PaymentSnapshot,
  after: Partial<PaymentSnapshot>,
): boolean {
  const statusChanged =
    after.status !== undefined && after.status !== before.status;
  const amountChanged =
    after.amount !== undefined && !sameMoney(after.amount, before.amount);
  return statusChanged || amountChanged;
}

/** Compara montos con tolerancia de céntimo, para no registrar 80 -> 80.00. */
export function sameMoney(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.005;
}

/**
 * Escribe una línea de bitácora. Recibe el cliente (`tx`) para poder correr
 * dentro de la misma transacción que el cambio: o se guardan los dos, o
 * ninguno. Un pago nunca queda registrado sin su línea.
 */
export async function recordPaymentChange(
  tx: Prisma.TransactionClient,
  params: {
    actor: SessionUser;
    member: MemberContext;
    action: "UPDATE" | "DELETE";
    before: PaymentSnapshot;
    after: PaymentSnapshot | null;
  },
) {
  const { actor, member, action, before, after } = params;

  await tx.paymentLog.create({
    data: {
      actorId: actor.id,
      actorName: actor.name ?? actor.username,
      actorUsername: actor.username,
      actorRole: actor.role,

      memberId: member.id,
      memberName: member.name,
      groupId: member.groupId,
      groupName: member.groupName,
      eventId: member.eventId,
      eventName: member.eventName,

      action,
      previousStatus: before.status,
      previousAmount: before.amount,
      newStatus: after?.status ?? null,
      newAmount: after?.amount ?? null,
    },
  });
}
