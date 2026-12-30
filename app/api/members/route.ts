import { HttpError, handleApi, requireGroupAccess } from "@/lib/guards";
import { duplicateMessage, findDuplicate } from "@/lib/duplicates";
import { getGroupStats } from "@/lib/member-totals";
import { memberSelect, toMemberDTO } from "@/lib/members";
import { prisma } from "@/lib/prisma";
import { newToken } from "@/lib/tokens";
import { memberCreateSchema, parseBody, readJson } from "@/lib/validation";

export async function POST(request: Request) {
  return handleApi(async () => {
    const data = parseBody(memberCreateSchema, await readJson(request));

    // Aquí se corta cualquier intento de agregar gente al grupo de otro líder.
    const { group } = await requireGroupAccess(data.groupId, "write");

    // Aviso de repetido: se busca en TODO el evento, no solo en este grupo.
    // Devuelve 409 la primera vez; quien inscribe confirma y el cliente
    // reintenta con force, porque dos personas sí pueden llamarse igual.
    if (!data.force) {
      const existing = await prisma.member.findMany({
        where: { group: { eventId: group.eventId } },
        select: {
          id: true,
          name: true,
          groupId: true,
          group: { select: { name: true } },
        },
      });

      const match = findDuplicate(
        data.name,
        data.groupId,
        existing.map((m) => ({
          id: m.id,
          name: m.name,
          groupId: m.groupId,
          groupName: m.group.name,
        })),
      );
      if (match) throw new HttpError(409, duplicateMessage(match));
    }

    const member = await prisma.member.create({
      data: {
        groupId: data.groupId,
        name: data.name,
        phone: data.phone ?? null,
        emergencyContactName: data.emergencyContactName ?? null,
        emergencyContactPhone: data.emergencyContactPhone ?? null,
        // Código que va dentro del QR de check-in de esta persona.
        qrToken: newToken(),
      },
      select: memberSelect,
    });

    return {
      member: toMemberDTO(member),
      stats: await getGroupStats(group.id, group.event.feeAmount),
    };
  });
}
