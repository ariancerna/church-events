import { getPoll } from "@/lib/data";
import { HttpError, handleApi, requirePollManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { parseBody, pollUpdateSchema, readJson } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return handleApi(async () => {
    await requirePollManager();
    const { id } = await params;
    const input = parseBody(pollUpdateSchema, await readJson(request));

    const exists = await prisma.poll.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new HttpError(404, "La encuesta no existe.");

    const { eventId } = await prisma.poll.update({
      where: { id },
      data: {
        ...(input.question !== undefined && { question: input.question }),
        ...(input.isActive !== undefined && { isActive: input.isActive }),
      },
      select: { eventId: true },
    });

    return { poll: await getPoll(eventId, id) };
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  return handleApi(async () => {
    await requirePollManager();
    const { id } = await params;

    const exists = await prisma.poll.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new HttpError(404, "La encuesta no existe.");

    // onDelete: Cascade -> también se borran sus votos.
    await prisma.poll.delete({ where: { id } });
    return { ok: true };
  });
}
