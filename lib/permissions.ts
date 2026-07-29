import type { Role } from "@prisma/client";

/**
 * ---------------------------------------------------------------------------
 * ÚNICA CONSTANTE A CAMBIAR si algún día el pastor debe poder gestionar.
 *
 *   false -> el pastor ve todo pero NO edita nada (configuración actual)
 *   true  -> el pastor tiene exactamente los mismos permisos que el admin
 *
 * Al cambiarla, todos los guards del backend y toda la UI se ajustan solos.
 * ---------------------------------------------------------------------------
 */
export const PASTOR_CAN_MANAGE = false;

/** Puede crear/editar/eliminar eventos, grupos y usuarios. */
export function canManage(role: Role): boolean {
  return role === "ADMIN" || (role === "PASTOR" && PASTOR_CAN_MANAGE);
}

/** Puede ver todos los eventos y todos los grupos (no solo los suyos). */
export function canViewEverything(role: Role): boolean {
  return role === "ADMIN" || role === "PASTOR";
}

/** Puede crear/editar usuarios. Reservado al admin salvo que se active el flag. */
export function canManageUsers(role: Role): boolean {
  return canManage(role);
}

/**
 * EXCEPCIÓN al modo solo lectura del pastor: las encuestas de predicción son
 * parte de animar el evento, no de la administración financiera, así que el
 * pastor sí puede crearlas, editarlas y abrirlas o cerrarlas.
 */
export function canManagePolls(role: Role): boolean {
  return role === "ADMIN" || role === "PASTOR";
}

/**
 * EXCEPCIÓN al modo solo lectura del pastor: marcar la llegada de la gente el
 * día del evento. Admin y pastor pueden hacerlo en cualquier grupo; el líder,
 * únicamente en los suyos (eso se valida aparte, con el grupo en la mano).
 */
export function canCheckInAnyGroup(role: Role): boolean {
  return role === "ADMIN" || role === "PASTOR";
}

/**
 * Bitácora de pagos: SOLO el administrador, sin excepción y sin depender de
 * `PASTOR_CAN_MANAGE`. Es el registro de quién tocó el dinero de la gente; su
 * valor está en que lo revise una sola persona, no todo el que pueda editar.
 */
export function canViewPaymentLog(role: Role): boolean {
  return role === "ADMIN";
}

/**
 * Bitácora de cuentas: SOLO el administrador, por lo mismo que la de pagos.
 * Aquí se ve quién ascendió a quién y quién le cambió la contraseña a quién;
 * su valor está en que la revise alguien distinto del que hace los cambios.
 */
export function canViewUserLog(role: Role): boolean {
  return role === "ADMIN";
}

/** Ruta del panel principal según el rol. */
export function dashboardPath(role: Role): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "PASTOR":
      return "/pastor";
    case "LEADER":
      return "/lider";
  }
}

/** Prefijo de ruta que le corresponde a cada rol (para construir enlaces). */
export function rolePrefix(role: Role): string {
  return dashboardPath(role);
}

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrador",
  PASTOR: "Pastor",
  LEADER: "Líder",
};
