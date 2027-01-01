import { getPollResults } from "@/lib/data";
import { HttpError, handleApi } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import { parseBody, readJson, voteSchema } from "@/lib/validation";

type Params = { params: Promise<{ votingCode: string }> };

/**
 * Endpoints PÚBLICOS de la encuesta. Solo exponen la pregunta y el marcador:
 * nunca datos de pagos, integrantes ni de otros eventos.
 */

/**
 * Cuánto reutiliza Vercel el marcador antes de volver a calcularlo.
 *
 * Con la encuesta abierta, cada celular lo pide cada pocos segundos y a todos les
 * toca lo mismo. Con 300 personas son unas 50 peticiones por segundo; así casi
 * todas las contesta la red de Vercel sin despertar a la app ni a la base.
 *
 * Tiene que ser menos de lo que espera `useLiveResults` después de votar.
 */
const SHARED_SECONDS = 2;

export async function GET(_request: Request, { params }: Params) {
  const response = await handleApi(async () => {
    const { votingCode } = await params;
    const results = await getPollResults(votingCode);
    if (!results) throw new HttpError(404, "Esta encuesta no existe.");
    return results;
  });
  // `max-age=0`: lo guarda Vercel, no el celular. Los errores no se guardan.
  if (response.ok) {
    response.headers.set(
      "Cache-Control",
      `public, max-age=0, s-maxage=${SHARED_SECONDS}`,
    );
  }
  return response;
}

export async function POST(request: Request, { params }: Params) {
  return handleApi(async () => {
    const { votingCode } = await params;

    // OJO con este número: en un campamento vota todo el mundo a la vez desde
    // el mismo WiFi, así que para el servidor son cientos de peticiones de UNA sola
    // IP. Un tope bajo aquí no frena a un abusador, deja fuera a la mitad de la
    // congregación justo en el momento en que la encuesta importa. Lo que evita
    // el voto repetido de verdad es el `voterToken` (@@unique en Vote); esto es
    // solo un freno para que un script no reviente la base.
    await enforceRateLimit(`voto:${clientIp(request.headers)}`, {
      limit: 300,
      windowMs: 60_000,
      message: "Demasiados intentos. Espera un minuto.",
    });

    const data = parseBody(voteSchema, await readJson(request));

    const poll = await prisma.poll.findUnique({
      where: { votingCode },
      select: { id: true, eventId: true, isActive: true },
    });
    if (!poll) throw new HttpError(404, "Esta encuesta no existe.");
    if (!poll.isActive) throw new HttpError(403, "La votación está cerrada.");

    // La votación es exclusiva de su evento: solo valen los grupos de ese
    // evento, aunque haya otros eventos activos al mismo tiempo.
    const group = await prisma.group.findUnique({
      where: { id: data.groupId },
      select: { id: true, eventId: true },
    });
    if (!group || group.eventId !== poll.eventId) {
      throw new HttpError(400, "Ese grupo no participa en esta votación.");
    }

    const already = await prisma.vote.findUnique({
      where: { pollId_voterToken: { pollId: poll.id, voterToken: data.voterToken } },
      select: { groupId: true },
    });

    if (!already) {
      await prisma.vote.create({
        data: {
          pollId: poll.id,
          groupId: group.id,
          voterName: data.voterName ?? null,
          voterToken: data.voterToken,
        },
      });
    }

    const results = await getPollResults(votingCode);
    return {
      ...results,
      alreadyVoted: true,
      // Si ya había votado antes, respetamos su voto original.
      myGroupId: already?.groupId ?? group.id,
      wasRepeat: Boolean(already),
    };
  });
}
