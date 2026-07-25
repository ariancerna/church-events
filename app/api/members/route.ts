import { handleApi, requireGroupAccess } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { newToken } from "@/lib/tokens";
import { memberCreateSchema, parseBody, readJson } from "@/lib/validation";

export async function POST(request: Request) {
  return handleApi(async () => {
    const data = parseBody(memberCreateSchema, await readJson(request));

    // Aquí se corta cualquier intento de agregar gente al grupo de otro líder.
    await requireGroupAccess(data.groupId, "write");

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
      select: {
        id: true,
        name: true,
        phone: true,
        emergencyContactName: true,
        emergencyContactPhone: true,
        paymentStatus: true,
        amountPaid: true,
        notes: true,
        checkedIn: true,
        checkedInAt: true,
      },
    });

    return {
      member: {
        ...member,
        amountPaid: Number(member.amountPaid),
        checkedInAt: member.checkedInAt ? member.checkedInAt.toISOString() : null,
      },
    };
  });
}
