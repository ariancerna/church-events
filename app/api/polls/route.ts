import { getPoll } from "@/lib/data";
import { HttpError, handleApi, requirePollManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { newToken } from "@/lib/tokens";
import { parseBody, pollCreateSchema, readJson } from "@/lib/validation";

/** Crear una encuesta de predicción. Admin y pastor. */
export async function POST(request: Request) {
  return handleApi(async () => {
    await requirePollManager();
    const data = parseBody(pollCreateSchema, await readJson(request));

    const event = await prisma.event.findUnique({
      where: { id: data.eventId },
      select: { id: true },
    });
    if (!event) throw new HttpError(404, "El evento no existe.");

    const poll = await prisma.poll.create({
      data: {
        eventId: data.eventId,
        question: data.question,
        isActive: data.isActive ?? false,
        votingCode: newToken(),
      },
      select: { id: true },
    });

    return { poll: await getPoll(data.eventId, poll.id) };
  });
}
