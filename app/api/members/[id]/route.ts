import { handleApi, requireMemberAccess } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { memberUpdateSchema, parseBody, readJson } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return handleApi(async () => {
    const { id } = await params;
    // Valida sesión + que el integrante pertenezca a un grupo al que
    // este usuario tiene permiso de escritura.
    await requireMemberAccess(id, "write");

    const input = parseBody(memberUpdateSchema, await readJson(request));

    await prisma.member.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.phone !== undefined && { phone: input.phone }),
        ...(input.emergencyContactName !== undefined && {
          emergencyContactName: input.emergencyContactName,
        }),
        ...(input.emergencyContactPhone !== undefined && {
          emergencyContactPhone: input.emergencyContactPhone,
        }),
        ...(input.paymentStatus !== undefined && {
          paymentStatus: input.paymentStatus,
        }),
        ...(input.amountPaid !== undefined && { amountPaid: input.amountPaid }),
        ...(input.notes !== undefined && { notes: input.notes }),
      },
    });

    return { ok: true };
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  return handleApi(async () => {
    const { id } = await params;
    await requireMemberAccess(id, "write");
    await prisma.member.delete({ where: { id } });
    return { ok: true };
  });
}
