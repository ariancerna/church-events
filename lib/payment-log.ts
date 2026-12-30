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
  change: PaymentChange,
) {
  await tx.paymentLog.create({ data: logEntry(change) });
}

type PaymentChange = {
  actor: SessionUser;
  member: MemberContext;
  action: "UPDATE" | "DELETE";
  before: PaymentSnapshot;
  after: PaymentSnapshot | null;
};

function logEntry({ actor, member, action, before, after }: PaymentChange) {
  return {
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
  };
}

/**
 * Lee el pago de un integrante y lo deja bloqueado hasta que termine la
 * transacción. El "antes" de la bitácora tiene que salir de aquí: si dos
 * personas cambian el mismo pago a la vez, la segunda espera y ve lo que dejó
 * la primera. Leyéndolo fuera, las dos líneas dirían partir del mismo monto.
 *
 * Devuelve null si el integrante ya no existe.
 */
export async function lockMemberPayment(
  tx: Prisma.TransactionClient,
  memberId: string,
): Promise<(PaymentSnapshot & { name: string }) | null> {
  const [row] = await tx.$queryRaw<
    { name: string; paymentStatus: PaymentStatus; amountPaid: Prisma.Decimal }[]
  >`SELECT "name", "paymentStatus", "amountPaid" FROM "Member" WHERE "id" = ${memberId} FOR UPDATE`;

  if (!row) return null;
  return {
    name: row.name,
    status: row.paymentStatus,
    amount: Number(row.amountPaid),
  };
}

/**
 * Deja una línea por cada integrante que va a desaparecer al borrar su grupo o
 * su evento. Postgres los borra en cascada sin pasar por la app, así que sin
 * esto era la única forma de quitar un pago sin dejar rastro.
 *
 * Bloquea de arriba abajo (evento, grupos, integrantes) para que nadie pueda
 * inscribir ni cobrar a alguien entre que se anota y se borra. El borrado tiene
 * que ir después, en la misma transacción.
 */
export async function recordCascadeDeletion(
  tx: Prisma.TransactionClient,
  actor: SessionUser,
  target: { eventId: string } | { groupId: string },
) {
  if ("eventId" in target) {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${target.eventId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "Group" WHERE "eventId" = ${target.eventId} ORDER BY "id" FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "Member" WHERE "groupId" IN (SELECT "id" FROM "Group" WHERE "eventId" = ${target.eventId}) ORDER BY "id" FOR UPDATE`;
  } else {
    await tx.$queryRaw`SELECT "id" FROM "Group" WHERE "id" = ${target.groupId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "Member" WHERE "groupId" = ${target.groupId} ORDER BY "id" FOR UPDATE`;
  }

  const members = await tx.member.findMany({
    where: "eventId" in target ? { group: { eventId: target.eventId } } : target,
    orderBy: [{ groupId: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      paymentStatus: true,
      amountPaid: true,
      group: {
        select: { id: true, name: true, event: { select: { id: true, name: true } } },
      },
    },
  });

  await tx.paymentLog.createMany({
    data: members.map((m) =>
      logEntry({
        actor,
        member: {
          id: m.id,
          name: m.name,
          groupId: m.group.id,
          groupName: m.group.name,
          eventId: m.group.event.id,
          eventName: m.group.event.name,
        },
        action: "DELETE",
        before: { status: m.paymentStatus, amount: Number(m.amountPaid) },
        after: null,
      }),
    ),
  });
}
