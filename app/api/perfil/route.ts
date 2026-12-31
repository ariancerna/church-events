import bcrypt from "bcryptjs";
import { headers } from "next/headers";

import { HttpError, handleApi, requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import { diffUser, isMeaningfulChange, recordUserChange } from "@/lib/user-log";
import { parseBody, profileUpdateSchema, readJson } from "@/lib/validation";

/**
 * "Mi perfil": cada quien edita su nombre, su usuario, su correo y su
 * contraseña. Nadie edita a nadie más — el id sale de la sesión, nunca del
 * cuerpo de la petición, así que no hay forma de apuntar a otra cuenta.
 *
 * El rol y el estado activo no se tocan aquí a propósito: ver
 * `profileUpdateSchema`.
 */
export async function PATCH(request: Request) {
  return handleApi(async () => {
    const session = await requireUser();
    const input = parseBody(profileUpdateSchema, await readJson(request));

    const me = await prisma.user.findUnique({
      where: { id: session.id },
      select: {
        id: true,
        password: true,
        name: true,
        username: true,
        email: true,
        role: true,
        active: true,
      },
    });
    if (!me) throw new HttpError(401, "Tu sesión ya no es válida.");

    // Para cambiar la contraseña hay que saber la actual. Sin esto, quien
    // encontrara un celular con la sesión abierta —lo más probable en un
    // campamento— podría quedarse con la cuenta para siempre en dos toques,
    // en vez de solo hasta que caduque el token.
    if (input.newPassword) {
      if (!input.currentPassword) {
        throw new HttpError(400, "Escribe tu contraseña actual para cambiarla.");
      }

      // Un freno suave: la sesión ya es de esta persona, así que esto no
      // protege gran cosa, pero tampoco cuesta nada y evita usar la ruta para
      // probar contraseñas a destajo contra bcrypt.
      await enforceRateLimit(`perfil:${clientIp(await headers())}:${me.id}`, {
        limit: 10,
        windowMs: 5 * 60_000,
        message: "Demasiados intentos. Espera unos minutos.",
      });

      const ok = await bcrypt.compare(input.currentPassword, me.password);
      if (!ok) throw new HttpError(400, "Tu contraseña actual no es correcta.");
    }

    if (input.username) {
      const taken = await prisma.user.findUnique({
        where: { username: input.username },
        select: { id: true },
      });
      if (taken && taken.id !== me.id) {
        throw new HttpError(409, "Ese nombre de usuario ya está en uso.");
      }
    }

    if (input.email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (emailTaken && emailTaken.id !== me.id) {
        throw new HttpError(409, "Ese correo ya está en uso por otro usuario.");
      }
    }

    const password = input.newPassword
      ? await bcrypt.hash(input.newPassword, 12)
      : null;

    await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: me.id },
        data: {
          name: input.name,
          username: input.username,
          email: input.email ?? null,
          ...(password ? { password } : {}),
        },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          role: true,
          active: true,
        },
      });

      // Editarse a uno mismo también se registra, con el actor y el afectado
      // siendo la misma persona. No es por desconfianza: es que si alguien se
      // hace con una sesión ajena y se cambia el usuario y la contraseña, esa
      // línea es la única señal de que pasó.
      const change = diffUser(me, updated, password !== null);
      if (isMeaningfulChange(change)) {
        await recordUserChange(tx, {
          actor: session,
          target: updated,
          action: "UPDATE",
          change,
        });
      }
    });

    return { ok: true };
  });
}
