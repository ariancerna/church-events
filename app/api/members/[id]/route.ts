import { HttpError, handleApi, requireMemberAccess } from "@/lib/guards";
import { getGroupStats } from "@/lib/member-totals";
import { memberSelect, toMemberDTO } from "@/lib/members";
import { prisma } from "@/lib/prisma";
import {
  isPaymentChange,
  lockMemberPayment,
  recordPaymentChange,
} from "@/lib/payment-log";
import { memberUpdateSchema, parseBody, readJson } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return handleApi(async () => {
    const { id } = await params;
    // Valida sesión + que el integrante pertenezca a un grupo al que
    // este usuario tiene permiso de escritura.
    const { user, group } = await requireMemberAccess(id, "write");

    const input = parseBody(memberUpdateSchema, await readJson(request));

    // El cambio y su línea de bitácora se guardan juntos: si algo falla, no
    // queda un pago modificado sin rastro de quién lo tocó.
    return prisma.$transaction(async (tx) => {
      const before = await lockMemberPayment(tx, id);
      if (!before) throw new HttpError(404, "El integrante no existe.");

      const updated = await tx.member.update({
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
        select: memberSelect,
      });
      const member = toMemberDTO(updated);
      const after = { status: member.paymentStatus, amount: member.amountPaid };

      if (isPaymentChange(before, after)) {
        await recordPaymentChange(tx, {
          actor: user,
          member: {
            id,
            name: member.name,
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

      // Lo que quedó guardado, para que la pantalla muestre eso y no lo que
      // ella creía haber mandado.
      return {
        member,
        stats: await getGroupStats(group.id, group.event.feeAmount, tx),
      };
    });
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  return handleApi(async () => {
    const { id } = await params;
    const { user, group } = await requireMemberAccess(id, "write");

    // Eliminar a alguien que ya había pagado saca ese dinero de todos los
    // totales, así que siempre queda registrado, haya pagado o no.
    return prisma.$transaction(async (tx) => {
      const before = await lockMemberPayment(tx, id);
      if (!before) throw new HttpError(404, "El integrante no existe.");

      await recordPaymentChange(tx, {
        actor: user,
        member: {
          id,
          name: before.name,
          groupId: group.id,
          groupName: group.name,
          eventId: group.eventId,
          eventName: group.event.name,
        },
        action: "DELETE",
        before,
        after: null,
      });
      await tx.member.delete({ where: { id } });

      return { stats: await getGroupStats(group.id, group.event.feeAmount, tx) };
    });
  });
}
