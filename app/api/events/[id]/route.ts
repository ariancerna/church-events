import { HttpError, handleApi, requireManager } from "@/lib/guards";
import { recordCascadeDeletion } from "@/lib/payment-log";
import { prisma } from "@/lib/prisma";
import { eventUpdateSchema, parseBody, readJson } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return handleApi(async () => {
    await requireManager();
    const { id } = await params;
    const input = parseBody(eventUpdateSchema, await readJson(request));

    const exists = await prisma.event.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new HttpError(404, "El evento no existe.");

    await prisma.event.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.description !== undefined && { description: input.description }),
        ...(input.eventType !== undefined && { eventType: input.eventType }),
        ...(input.date !== undefined && { date: input.date }),
        ...(input.feeAmount !== undefined && { feeAmount: input.feeAmount }),
        ...(input.isArchived !== undefined && { isArchived: input.isArchived }),
      },
    });

    return { ok: true };
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  return handleApi(async () => {
    const user = await requireManager();
    const { id } = await params;

    const exists = await prisma.event.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new HttpError(404, "El evento no existe.");

    // El schema tiene onDelete: Cascade -> se borran grupos e integrantes. Cada
    // integrante deja su línea en la bitácora de pagos antes de irse.
    await prisma.$transaction(async (tx) => {
      await recordCascadeDeletion(tx, user, { eventId: id });
      await tx.event.delete({ where: { id } });
    });
    return { ok: true };
  });
}
