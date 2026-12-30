import { getPoll } from "@/lib/data";
import { HttpError, handleApi, requirePollManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { newToken } from "@/lib/tokens";
import { manualVoteSchema, parseBody, readJson } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

/** Tope de votos a mano por grupo: si hace falta más, es un error de dedo. */
const MAX_MANUAL_PER_GROUP = 500;

/**
 * Registrar (o quitar) votos a mano en una encuesta. Admin y pastor, igual que
 * el resto de la gestión de encuestas.
 *
 * Sirve para la gente que vota a mano alzada o que no trae móvil. Los votos se
 * guardan como votos de verdad —así el marcador y los porcentajes salen de un
 * solo sitio— pero marcados con `isManual` y con el nombre de quien los añadió.
 *
 * A diferencia del voto público, aquí no se exige que la encuesta esté abierta:
 * lo normal es cerrarla y después cuadrar los votos de papel.
 */
export async function POST(request: Request, { params }: Params) {
  return handleApi(async () => {
    const user = await requirePollManager();
    const { id } = await params;
    const { groupId, delta } = parseBody(manualVoteSchema, await readJson(request));

    const poll = await prisma.poll.findUnique({
      where: { id },
      select: { id: true, eventId: true },
    });
    if (!poll) throw new HttpError(404, "La encuesta no existe.");

    // Misma regla que en el voto público: solo valen los grupos de ESE evento.
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, eventId: true, name: true },
    });
    if (!group || group.eventId !== poll.eventId) {
      throw new HttpError(400, "Ese grupo no participa en esta votación.");
    }

    const manualVotes = await prisma.vote.findMany({
      where: { pollId: poll.id, groupId: group.id, isManual: true },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });

    if (delta > 0) {
      if (manualVotes.length + delta > MAX_MANUAL_PER_GROUP) {
        throw new HttpError(
          400,
          `Máximo ${MAX_MANUAL_PER_GROUP} votos a mano por grupo.`,
        );
      }
      await prisma.vote.createMany({
        data: Array.from({ length: delta }, () => ({
          pollId: poll.id,
          groupId: group.id,
          // No hay navegador detrás: el token solo cumple con el @@unique.
          voterToken: `manual:${newToken(12)}`,
          isManual: true,
          addedById: user.id,
          addedByName: user.name ?? user.username,
        })),
      });
    } else {
      // Quitar SOLO votos manuales, empezando por el último: los votos del
      // público no se tocan desde aquí bajo ninguna circunstancia.
      const toRemove = manualVotes.slice(0, -delta).map((v) => v.id);
      if (toRemove.length === 0) {
        throw new HttpError(
          400,
          `${group.name} no tiene votos registrados a mano que quitar.`,
        );
      }
      await prisma.vote.deleteMany({ where: { id: { in: toRemove } } });
    }

    return { poll: await getPoll(poll.eventId, poll.id) };
  });
}
