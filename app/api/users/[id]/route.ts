import bcrypt from "bcryptjs";

import { HttpError, handleApi, requireUserManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { parseBody, readJson, userUpdateSchema } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

/** Impide quedarse sin ningún administrador activo (te dejaría fuera de la app). */
async function assertNotLastAdmin(userId: string) {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, active: true },
  });
  if (target?.role !== "ADMIN" || !target.active) return;

  const admins = await prisma.user.count({
    where: { role: "ADMIN", active: true },
  });
  if (admins <= 1) {
    throw new HttpError(
      400,
      "No puedes dejar la app sin administradores activos. Crea otro admin primero.",
    );
  }
}

export async function PATCH(request: Request, { params }: Params) {
  return handleApi(async () => {
    const currentUser = await requireUserManager();
    const { id } = await params;
    const input = parseBody(userUpdateSchema, await readJson(request));

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });
    if (!target) throw new HttpError(404, "El usuario no existe.");

    const isSelf = target.id === currentUser.id;

    // Nadie puede quitarse a sí mismo el acceso por accidente.
    if (isSelf && input.role !== undefined && input.role !== target.role) {
      throw new HttpError(400, "No puedes cambiar tu propio rol.");
    }
    if (isSelf && input.active === false) {
      throw new HttpError(400, "No puedes desactivar tu propio usuario.");
    }

    const losesAdmin =
      (input.role !== undefined && input.role !== "ADMIN") || input.active === false;
    if (losesAdmin) await assertNotLastAdmin(id);

    if (input.username) {
      const taken = await prisma.user.findUnique({
        where: { username: input.username },
        select: { id: true },
      });
      if (taken && taken.id !== id) {
        throw new HttpError(409, "Ese nombre de usuario ya está en uso.");
      }
    }

    await prisma.user.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.username !== undefined && { username: input.username }),
        ...(input.role !== undefined && { role: input.role }),
        ...(input.active !== undefined && { active: input.active }),
        // Contraseña vacía = "no la cambies".
        ...(input.password
          ? { password: await bcrypt.hash(input.password, 12) }
          : {}),
      },
    });

    return { ok: true };
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  return handleApi(async () => {
    const currentUser = await requireUserManager();
    const { id } = await params;

    if (id === currentUser.id) {
      throw new HttpError(400, "No puedes eliminar tu propio usuario.");
    }

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!target) throw new HttpError(404, "El usuario no existe.");

    await assertNotLastAdmin(id);

    // Los grupos que lideraba quedan sin líder (onDelete: SetNull), no se borran.
    await prisma.user.delete({ where: { id } });
    return { ok: true };
  });
}
