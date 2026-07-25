import { HttpError, handleApi, requireManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { packingListSchema, parseBody, readJson } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

/** Reemplaza la lista completa de "qué llevar" del evento. */
export async function PUT(request: Request, { params }: Params) {
  return handleApi(async () => {
    await requireManager();
    const { id } = await params;
    const { packingList } = parseBody(packingListSchema, await readJson(request));

    const exists = await prisma.event.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new HttpError(404, "El evento no existe.");

    await prisma.event.update({ where: { id }, data: { packingList } });
    return { packingList };
  });
}
