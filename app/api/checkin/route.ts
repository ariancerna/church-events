import { HttpError, handleApi, requireCheckInAccess } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { checkInSchema, parseBody, readJson } from "@/lib/validation";

/**
 * Marca (o desmarca) la llegada de un integrante.
 *
 * Acepta dos formas de identificarlo:
 *   - `qrToken`: lo que viene dentro del QR escaneado con la cámara
 *   - `memberId`: respaldo manual, tocando el nombre en la lista
 *
 * En ambos casos se resuelve primero a qué grupo pertenece la persona y luego
 * se comprueba el permiso sobre ESE grupo: un líder nunca puede marcar la
 * llegada de alguien de otro grupo, ni escaneando un QR ajeno.
 */
export async function POST(request: Request) {
  return handleApi(async () => {
    const data = parseBody(checkInSchema, await readJson(request));

    if (!data.qrToken && !data.memberId) {
      throw new HttpError(400, "Falta el código QR o el integrante.");
    }

    const member = data.qrToken
      ? await prisma.member.findUnique({
          where: { qrToken: data.qrToken },
          select: { id: true, name: true, groupId: true, checkedIn: true },
        })
      : await prisma.member.findUnique({
          where: { id: data.memberId },
          select: { id: true, name: true, groupId: true, checkedIn: true },
        });

    if (!member) {
      throw new HttpError(
        404,
        data.qrToken
          ? "Ese código QR no corresponde a ningún integrante."
          : "El integrante no existe.",
      );
    }

    const { group } = await requireCheckInAccess(member.groupId);

    const updated = await prisma.member.update({
      where: { id: member.id },
      data: {
        checkedIn: data.checkedIn,
        checkedInAt: data.checkedIn ? new Date() : null,
      },
      select: { id: true, name: true, checkedIn: true, checkedInAt: true },
    });

    const [arrived, total] = await Promise.all([
      prisma.member.count({ where: { groupId: group.id, checkedIn: true } }),
      prisma.member.count({ where: { groupId: group.id } }),
    ]);

    return {
      member: {
        id: updated.id,
        name: updated.name,
        checkedIn: updated.checkedIn,
        checkedInAt: updated.checkedInAt ? updated.checkedInAt.toISOString() : null,
      },
      groupId: group.id,
      groupName: group.name,
      // Ya venía marcado: útil para avisar "esta persona ya había llegado".
      wasAlreadyCheckedIn: member.checkedIn && data.checkedIn,
      arrived,
      total,
    };
  });
}
