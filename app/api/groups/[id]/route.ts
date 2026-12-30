import { HttpError, handleApi, requireGroupAccess, requireManager } from "@/lib/guards";
import { assertValidLeader } from "@/lib/leaders";
import { recordCascadeDeletion } from "@/lib/payment-log";
import { canManage } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { groupUpdateSchema, parseBody, readJson } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return handleApi(async () => {
    const { id } = await params;
    // "read" porque el líder de este grupo también puede entrar aquí:
    // más abajo se limita exactamente qué campo puede tocar.
    const { user } = await requireGroupAccess(id, "read");
    const input = parseBody(groupUpdateSchema, await readJson(request));

    if (!canManage(user.role)) {
      // Un líder solo puede editar la misión de SU grupo. Nada más.
      const touched = Object.keys(input);
      if (touched.some((key) => key !== "mission")) {
        throw new HttpError(403, "Solo puedes editar la misión de tu grupo.");
      }
    }

    if (input.leaderId !== undefined) {
      await assertValidLeader(input.leaderId);
    }

    await prisma.group.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.mission !== undefined && { mission: input.mission }),
        ...(input.leaderId !== undefined && { leaderId: input.leaderId }),
      },
    });

    return { ok: true };
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  return handleApi(async () => {
    const user = await requireManager();
    const { id } = await params;

    const exists = await prisma.group.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new HttpError(404, "El grupo no existe.");

    // onDelete: Cascade -> también se borran sus integrantes, y con ellos sus
    // pagos: cada uno deja su línea en la bitácora antes de irse.
    await prisma.$transaction(async (tx) => {
      await recordCascadeDeletion(tx, user, { groupId: id });
      await tx.group.delete({ where: { id } });
    });
    return { ok: true };
  });
}
