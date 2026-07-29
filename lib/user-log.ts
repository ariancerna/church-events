import "server-only";
import type { Prisma, Role } from "@prisma/client";

import type { SessionUser } from "@/lib/guards";

/**
 * Bitácora de la gestión de cuentas.
 *
 * Por qué existe: la app ya vigilaba el dinero (`lib/payment-log.ts`) pero no
 * los permisos. Ascender a alguien a administrador, desactivar a un líder en
 * plena inscripción o cambiarle la contraseña a otro no dejaba ningún rastro,
 * y son los únicos cambios de la app capaces de dar acceso a todo lo demás.
 *
 * Solo el administrador puede leerla (ver `canViewUserLog`).
 */

export type UserSnapshot = {
  name: string;
  username: string;
  email: string | null;
  role: Role;
  active: boolean;
};

export type UserChange = {
  previousRole: Role | null;
  newRole: Role | null;
  previousActive: boolean | null;
  newActive: boolean | null;
  passwordChanged: boolean;
  changedFields: string[];
};

/**
 * Qué cambió entre dos estados de una cuenta.
 *
 * El rol y el estado activo salen aparte, con su antes y su después, porque son
 * los que se consultan cuando algo huele mal. Del resto basta con saber que se
 * tocaron: el valor nuevo ya está en la cuenta.
 */
export function diffUser(
  before: UserSnapshot,
  after: UserSnapshot,
  passwordChanged = false,
): UserChange {
  const changedFields: string[] = [];
  if (before.name !== after.name) changedFields.push("name");
  if (before.username !== after.username) changedFields.push("username");
  if (before.email !== after.email) changedFields.push("email");

  const roleChanged = before.role !== after.role;
  const activeChanged = before.active !== after.active;

  return {
    previousRole: roleChanged ? before.role : null,
    newRole: roleChanged ? after.role : null,
    previousActive: activeChanged ? before.active : null,
    newActive: activeChanged ? after.active : null,
    passwordChanged,
    changedFields,
  };
}

/**
 * ¿Hay algo que registrar?
 *
 * Abrir "Editar" y pulsar Guardar sin tocar nada es de lo más normal. Si eso
 * dejara una línea, la bitácora se llenaría de ruido y dejaría de servir para
 * lo único que sirve: mirarla cuando algo pasó.
 */
export function isMeaningfulChange(change: UserChange): boolean {
  return (
    change.changedFields.length > 0 ||
    change.passwordChanged ||
    change.newRole !== null ||
    change.newActive !== null
  );
}

/**
 * Escribe una línea. Recibe el cliente (`tx`) para correr dentro de la misma
 * transacción que el cambio: o se guardan los dos, o ninguno.
 */
export async function recordUserChange(
  tx: Prisma.TransactionClient,
  params: {
    actor: SessionUser;
    target: { id: string | null; name: string; username: string };
    action: "CREATE" | "UPDATE" | "DELETE";
    change?: Partial<UserChange>;
  },
) {
  const { actor, target, action, change } = params;

  await tx.userLog.create({
    data: {
      actorId: actor.id,
      actorName: actor.name ?? actor.username,
      actorUsername: actor.username,
      actorRole: actor.role,

      targetId: target.id,
      targetName: target.name,
      targetUsername: target.username,

      action,
      previousRole: change?.previousRole ?? null,
      newRole: change?.newRole ?? null,
      previousActive: change?.previousActive ?? null,
      newActive: change?.newActive ?? null,
      passwordChanged: change?.passwordChanged ?? false,
      changedFields: change?.changedFields ?? [],
    },
  });
}
