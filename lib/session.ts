import "server-only";
import { cache } from "react";
import type { Role } from "@prisma/client";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export type SessionUser = {
  id: string;
  name?: string | null;
  username: string;
  role: Role;
};

/**
 * El usuario de la petición actual, verificado contra la base de datos.
 *
 * La sesión es un JWT de siete días (ver `auth.config.ts`): el id y el rol
 * viajan dentro del token y nadie los refresca solo. Si nos fiáramos del token,
 * desactivar a alguien no le quitaría el acceso hasta que caducara —hasta una
 * semana— y el botón "Desactivar" de la pantalla de usuarios sería decorativo.
 * Lo mismo al bajar a un admin a líder: conservaría el panel de administración.
 *
 * Por eso el rol sale SIEMPRE de la base y no del token. Es una consulta por
 * petición, que a esta escala no se nota y compra que echar a alguien surta
 * efecto de inmediato. `cache` hace que sea una de verdad: el layout y la página
 * preguntan los dos, y sin él se consultaba dos veces. Se olvida al terminar la
 * petición, así que la siguiente vuelve a mirar la base.
 *
 * Devuelve null si no hay sesión, si el usuario ya no existe o si está inactivo.
 */
export const currentUser = cache(async function currentUser(): Promise<SessionUser | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, username: true, role: true, active: true },
  });
  if (!user || !user.active) return null;

  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
  };
});
