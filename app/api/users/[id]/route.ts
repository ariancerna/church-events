import bcrypt from "bcryptjs";

import { HttpError, handleApi, requireUserManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { diffUser, isMeaningfulChange, recordUserChange } from "@/lib/user-log";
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
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        role: true,
        active: true,
      },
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

    if (input.email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (emailTaken && emailTaken.id !== id) {
        throw new HttpError(409, "Ese correo ya está en uso por otro usuario.");
      }
    }

    const password = input.password
      ? await bcrypt.hash(input.password, 12)
      : null;

    await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.username !== undefined && { username: input.username }),
          // Correo vacío = quitárselo. Al contrario que la contraseña, aquí sí
          // hay forma de expresar "ninguno", así que el vacío significa eso.
          ...(input.email !== undefined && { email: input.email }),
          ...(input.role !== undefined && { role: input.role }),
          ...(input.active !== undefined && { active: input.active }),
          // Contraseña vacía = "no la cambies".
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

      const change = diffUser(target, updated, password !== null);
      if (isMeaningfulChange(change)) {
        await recordUserChange(tx, {
          actor: currentUser,
          target: updated,
          action: "UPDATE",
          change,
        });
      }

      // Ponerle contraseña nueva ES atender la solicitud de "olvidé mi
      // contraseña", así que se cierra sola. Dejarla abierta obligaría al admin
      // a acordarse de un segundo clic, y la lista de pendientes dejaría de ser
      // de fiar en cuanto se le olvidara una vez.
      if (password) {
        await tx.passwordResetRequest.updateMany({
          where: { userId: id, status: "PENDING" },
          data: {
            status: "RESOLVED",
            resolvedById: currentUser.id,
            resolvedAt: new Date(),
          },
        });
      }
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
      select: { id: true, name: true, username: true, role: true, active: true },
    });
    if (!target) throw new HttpError(404, "El usuario no existe.");

    await assertNotLastAdmin(id);

    await prisma.$transaction(async (tx) => {
      // La línea se escribe ANTES de borrar. El `targetId` quedará en null por
      // el `onDelete: SetNull`, pero el nombre y el usuario se guardan por copia
      // y la línea se sigue entendiendo.
      await recordUserChange(tx, {
        actor: currentUser,
        target,
        action: "DELETE",
        change: { previousRole: target.role, previousActive: target.active },
      });

      // Los grupos que lideraba quedan sin líder (onDelete: SetNull), no se
      // borran.
      await tx.user.delete({ where: { id } });
    });

    return { ok: true };
  });
}
