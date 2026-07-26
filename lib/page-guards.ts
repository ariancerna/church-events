import "server-only";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";

import { auth } from "@/auth";
import {
  canManage,
  canViewEverything,
  canViewPaymentLog,
  dashboardPath,
} from "@/lib/permissions";

export type PageUser = { id: string; name: string; username: string; role: Role };

/**
 * Guards para páginas (Server Components). A diferencia de los de `guards.ts`,
 * estos redirigen en vez de lanzar un error, porque el usuario está navegando.
 * El middleware ya filtró antes; esto es la segunda barrera por si alguien
 * llega por otra vía.
 */
export async function getPageUser(): Promise<PageUser> {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return {
    id: session.user.id,
    name: session.user.name ?? session.user.username,
    username: session.user.username,
    role: session.user.role,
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

export async function requirePageLeader(): Promise<PageUser> {
  const user = await getPageUser();
  if (user.role !== "LEADER") redirect(dashboardPath(user.role));
  return user;
}
