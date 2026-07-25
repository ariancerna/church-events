import { HttpError, handleApi, requireManager } from "@/lib/guards";
import { assertValidLeader } from "@/lib/leaders";
import { prisma } from "@/lib/prisma";
import { newToken } from "@/lib/tokens";
import { groupCreateSchema, parseBody, readJson } from "@/lib/validation";

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireManager();
    const data = parseBody(groupCreateSchema, await readJson(request));

    const event = await prisma.event.findUnique({
      where: { id: data.eventId },
      select: { id: true },
    });
    if (!event) throw new HttpError(404, "El evento no existe.");

    await assertValidLeader(data.leaderId ?? null);

    const group = await prisma.group.create({
      data: {
        name: data.name,
        mission: data.mission ?? null,
        eventId: data.eventId,
        leaderId: data.leaderId ?? null,
        // Código del link público para que la gente suba fotos a este grupo.
        uploadCode: newToken(),
      },
      select: { id: true },
    });

    return { id: group.id };
  });
}
