import { HttpError, handleApi, requireUserManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import {
  parseBody,
  passwordResetResolveSchema,
  readJson,
} from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

/**
 * Cierra a mano una solicitud de "olvidé mi contraseña".
 *
 * Cuando el admin le pone contraseña nueva a la persona, la solicitud se cierra
 * sola (ver `app/api/users/[id]/route.ts`). Esto es para el otro caso: alguien
 * escribió un usuario que no existe, o pidió ayuda dos veces, o se arregló por
 * teléfono. Sin esta salida esas solicitudes se quedarían pendientes para
 * siempre y la lista dejaría de significar "cosas por hacer".
 */
export async function PATCH(request: Request, { params }: Params) {
  return handleApi(async () => {
    const currentUser = await requireUserManager();
    const { id } = await params;
    const { status } = parseBody(
      passwordResetResolveSchema,
      await readJson(request),
    );

    const target = await prisma.passwordResetRequest.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!target) throw new HttpError(404, "La solicitud no existe.");
    if (target.status !== "PENDING") {
      throw new HttpError(409, "Esa solicitud ya fue atendida.");
    }

    await prisma.passwordResetRequest.update({
      where: { id },
      data: { status, resolvedById: currentUser.id, resolvedAt: new Date() },
    });

    return { ok: true };
  });
}
