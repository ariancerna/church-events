import { handleApi, requireManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { newToken } from "@/lib/tokens";
import { eventCreateSchema, parseBody, readJson } from "@/lib/validation";

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireManager();
    const data = parseBody(eventCreateSchema, await readJson(request));

    const event = await prisma.event.create({
      data: {
        name: data.name,
        description: data.description ?? null,
        eventType: data.eventType ?? null,
        date: data.date ?? null,
        feeAmount: data.feeAmount ?? null,
        // Código del link público de información del evento.
        publicCode: newToken(),
      },
      select: { id: true },
    });

    return { id: event.id };
  });
}
