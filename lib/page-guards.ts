import "server-only";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";

import {
  canManage,
  canViewEverything,
  canViewPaymentLog,
  canViewUserLog,
  dashboardPath,
} from "@/lib/permissions";
import { sessionState } from "@/lib/session";

export type PageUser = { id: string; name: string; username: string; role: Role };

/**
 * Guards para páginas (Server Components). A diferencia de los de `guards.ts`,
 * estos redirigen en vez de lanzar un error, porque el usuario está navegando.
 * El middleware ya filtró antes; esto es la segunda barrera por si alguien
 * llega por otra vía.
 *
 * Y es la barrera que de verdad cuenta cuando a alguien se le quita el acceso:
 * el middleware corre en el runtime edge y no puede consultar la base, así que
 * dejará pasar a quien lleve un token válido aunque ya esté desactivado. Aquí
 * es donde se comprueba de verdad (ver `lib/session.ts`).
 *
 * Con un token viejo no basta con mandar a /login: el middleware vería la
 * sesión, devolvería al panel, y el navegador daría vueltas hasta rendirse. Hay
 * que borrar la cookie antes, y eso solo puede hacerlo una ruta de la API.
 */
export async function getPageUser(): Promise<PageUser> {
  const { user, stale } = await sessionState();
  if (stale) redirect("/api/sesion");
  if (!user) redirect("/login");
  return {
    id: user.id,
    name: user.name ?? user.username,
    username: user.username,
    role: user.role,
  };
}

export async function requirePageManager(): Promise<PageUser> {
  const user = await getPageUser();
  if (!canManage(user.role)) redirect(dashboardPath(user.role));
  return user;
}

export async function requirePageGlobalViewer(): Promise<PageUser> {
  const user = await getPageUser();
  if (!canViewEverything(user.role)) redirect(dashboardPath(user.role));
  return user;
}

/**
 * Bitácora de pagos. El middleware deja pasar a /admin a todo el que pueda
 * gestionar, que hoy es solo el admin; esta comprobación es la que garantiza
 * que siga siendo así aunque algún día se active `PASTOR_CAN_MANAGE`.
 */
export async function requirePagePaymentLogViewer(): Promise<PageUser> {
  const user = await getPageUser();
  if (!canViewPaymentLog(user.role)) redirect(dashboardPath(user.role));
  return user;
}

/** Bitácora de cuentas. Mismo criterio que la de pagos: solo el admin. */
export async function requirePageUserLogViewer(): Promise<PageUser> {
  const user = await getPageUser();
  if (!canViewUserLog(user.role)) redirect(dashboardPath(user.role));
  return user;
}

export async function requirePageLeader(): Promise<PageUser> {
  const user = await getPageUser();
  if (user.role !== "LEADER") redirect(dashboardPath(user.role));
  return user;
}
