import { handleApi, requireMemberAccess } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { isPaymentChange, recordPaymentChange } from "@/lib/payment-log";
import { memberUpdateSchema, parseBody, readJson } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return handleApi(async () => {
    const { id } = await params;
    // Valida sesión + que el integrante pertenezca a un grupo al que
    // este usuario tiene permiso de escritura.
    const { user, group, member } = await requireMemberAccess(id, "write");

    const input = parseBody(memberUpdateSchema, await readJson(request));

    const before = {
      status: member.paymentStatus,
      amount: Number(member.amountPaid),
    };
    const after = {
      status: input.paymentStatus ?? before.status,
      amount: input.amountPaid ?? before.amount,
    };
    const touchesMoney = isPaymentChange(before, {
      status: input.paymentStatus,
      amount: input.amountPaid,
    });

    // El cambio y su línea de bitácora se guardan juntos: si algo falla, no
    // queda un pago modificado sin rastro de quién lo tocó.
    await prisma.$transaction(async (tx) => {
      await tx.member.update({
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

      if (touchesMoney) {
        await recordPaymentChange(tx, {
          actor: user,
          member: {
            id: member.id,
            name: input.name ?? member.name,
            groupId: group.id,
            groupName: group.name,
            eventId: group.eventId,
            eventName: group.event.name,
          },
          action: "UPDATE",
          before,
          after,
        });
      }
    });

    return { ok: true };
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  return handleApi(async () => {
    const { id } = await params;
    const { user, group, member } = await requireMemberAccess(id, "write");

    // Eliminar a alguien que ya había pagado saca ese dinero de todos los
    // totales, así que siempre queda registrado, haya pagado o no.
    await prisma.$transaction(async (tx) => {
      await recordPaymentChange(tx, {
        actor: user,
        member: {
          id: member.id,
          name: member.name,
          groupId: group.id,
          groupName: group.name,
          eventId: group.eventId,
          eventName: group.event.name,
        },
        action: "DELETE",
        before: {
          status: member.paymentStatus,
          amount: Number(member.amountPaid),
        },
        after: null,
      });
      await tx.member.delete({ where: { id } });
    });

    return { ok: true };
  });
}
