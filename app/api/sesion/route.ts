import { redirect } from "next/navigation";

import { signOut } from "@/auth";
import { sessionState } from "@/lib/session";

/**
 * GET /api/sesion — cierra una sesión que ya no vale y lleva al login.
 *
 * Aquí llega quien tenía la app abierta cuando lo eliminaron, lo desactivaron o
 * le cambiaron el rol (ver `getPageUser`). Las páginas no pueden borrar cookies;
 * una ruta sí.
 *
 * Solo cierra sesiones viejas. Si la sesión es buena no la toca, así que un
 * enlace a esta dirección no sirve para sacar a nadie.
 */
export async function GET() {
  const { stale } = await sessionState();
  if (!stale) redirect("/");

  await signOut({ redirect: false });
  redirect("/login?sesion=cerrada");
}
