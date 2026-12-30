import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/http";
import {
  canCheckInAnyGroup,
  canManage,
  canManagePolls,
  canManageUsers,
  canViewEverything,
  canViewPaymentLog,
} from "@/lib/permissions";
import { currentUser } from "@/lib/session";
import type { SessionUser } from "@/lib/session";

export { HttpError };
export type { SessionUser };

/**
 * Hay sesión válida y el usuario sigue activo. Si no, 401.
 *
 * El rol que devuelve viene de la base, no del token: ver `lib/session.ts`.
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) {
    throw new HttpError(401, "Tu sesión ya no es válida. Vuelve a iniciar sesión.");
  }
  return user;
}

/** Puede crear/editar/eliminar (admin, o pastor si PASTOR_CAN_MANAGE). */
export async function requireManager(): Promise<SessionUser> {
  const user = await requireUser();
  if (!canManage(user.role)) {
    throw new HttpError(403, "No tienes permiso para realizar esta acción.");
  }
  return user;
}

/** Puede gestionar usuarios. */
export async function requireUserManager(): Promise<SessionUser> {
  const user = await requireUser();
  if (!canManageUsers(user.role)) {
    throw new HttpError(403, "No tienes permiso para gestionar usuarios.");
  }
  return user;
}

/** Puede leer la bitácora de pagos (solo el administrador). */
export async function requirePaymentLogViewer(): Promise<SessionUser> {
  const user = await requireUser();
  if (!canViewPaymentLog(user.role)) {
    throw new HttpError(403, "Solo el administrador puede ver el registro de pagos.");
  }
  return user;
}

/** Puede ver todos los eventos/grupos (admin y pastor). */
export async function requireGlobalViewer(): Promise<SessionUser> {
  const user = await requireUser();
  if (!canViewEverything(user.role)) {
    throw new HttpError(403, "No tienes acceso a esta información.");
  }
  return user;
}

/**
 * Control de acceso a un grupo concreto. Es la validación más importante de la
 * app: garantiza que un líder JAMÁS pueda leer ni escribir en un grupo que no
 * le pertenece, aunque escriba el id a mano en la URL o llame a la API directo.
 */
export async function requireGroupAccess(
  groupId: string,
  mode: "read" | "write",
) {
  const user = await requireUser();

  const group = await prisma.group.findUnique({
    where: { id: groupId },
    include: { event: true },
  });
  if (!group) throw new HttpError(404, "El grupo no existe.");

  if (canViewEverything(user.role)) {
    // Admin y pastor ven todo; escribir depende del flag PASTOR_CAN_MANAGE.
    if (mode === "write" && !canManage(user.role)) {
      throw new HttpError(403, "Tu rol es de solo lectura.");
    }
    return { user, group };
  }

  // Líder: solo su(s) grupo(s).
  if (group.leaderId !== user.id) {
    throw new HttpError(403, "Este grupo no está asignado a tu usuario.");
  }
  return { user, group };
}

/**
 * Encuestas de predicción: admin y pastor (excepción documentada al modo solo
 * lectura del pastor, ver `canManagePolls`).
 */
export async function requirePollManager(): Promise<SessionUser> {
  const user = await requireUser();
  if (!canManagePolls(user.role)) {
    throw new HttpError(403, "No tienes permiso para gestionar encuestas.");
  }
  return user;
}

/**
 * Check-in del día del evento: admin y pastor en cualquier grupo, el líder solo
 * en los suyos.
 */
export async function requireCheckInAccess(groupId: string) {
  const user = await requireUser();

  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: {
      id: true,
      name: true,
      eventId: true,
      leaderId: true,
      event: { select: { feeAmount: true } },
    },
  });
  if (!group) throw new HttpError(404, "El grupo no existe.");

  if (canCheckInAnyGroup(user.role)) return { user, group };

  if (group.leaderId !== user.id) {
    throw new HttpError(
      403,
      "Solo puedes marcar la llegada de los integrantes de tu grupo.",
    );
  }
  return { user, group };
}

/** Igual que `requireGroupAccess` pero partiendo del id de un integrante. */
export async function requireMemberAccess(
  memberId: string,
  mode: "read" | "write",
) {
  const member = await prisma.member.findUnique({ where: { id: memberId } });
  if (!member) throw new HttpError(404, "El integrante no existe.");
  const { user, group } = await requireGroupAccess(member.groupId, mode);
  return { user, group, member };
}

/** Envuelve un handler de API y traduce los HttpError a respuestas JSON. */
export async function handleApi<T>(fn: () => Promise<T>) {
  try {
    const data = await fn();
    return NextResponse.json(data ?? { ok: true });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[api]", error);
    return NextResponse.json(
      { error: "Ocurrió un error inesperado. Intenta de nuevo." },
      { status: 500 },
    );
  }
}
