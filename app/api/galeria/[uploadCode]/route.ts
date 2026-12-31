import { HttpError, handleApi } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import { MAX_PHOTO_BYTES, savePhoto } from "@/lib/storage";
import { parseBody, uploaderNameSchema } from "@/lib/validation";

type Params = { params: Promise<{ uploadCode: string }> };

/**
 * Subida PÚBLICA de fotos, sin login. La única barrera es el `uploadCode`, que
 * es un token aleatorio largo. Este endpoint no devuelve ningún dato del grupo
 * más allá de su nombre: nada de integrantes ni de pagos.
 */
export async function POST(request: Request, { params }: Params) {
  return handleApi(async () => {
    const { uploadCode } = await params;

    // Freno contra abuso. Va por IP y en un campamento todos comparten el WiFi,
    // así que el tope tiene que dar para que un grupo entero suba sus fotos a la
    // vez sin toparse con un 429. Se queda alto pero acotado porque cada archivo
    // llega hasta 10 MB y el almacenamiento no es infinito.
    await enforceRateLimit(`foto:${clientIp(request.headers)}`, {
      limit: 120,
      windowMs: 5 * 60_000,
      message: "Se han subido muchas fotos seguidas. Espera unos minutos.",
    });

    const group = await prisma.group.findUnique({
      where: { uploadCode },
      select: { id: true },
    });
    if (!group) throw new HttpError(404, "Este enlace de galería no existe.");

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new HttpError(400, "No se recibió ninguna imagen.");
    }

    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new HttpError(400, "Elige una imagen para subir.");
    }
    if (file.size > MAX_PHOTO_BYTES) {
      throw new HttpError(413, "La imagen pesa más de 10 MB.");
    }

    const uploaderName = parseBody(
      uploaderNameSchema,
      typeof form.get("uploaderName") === "string" ? form.get("uploaderName") : "",
    );

    const buffer = Buffer.from(await file.arrayBuffer());
    // savePhoto vuelve a comprobar el tamaño y verifica por los bytes que sea
    // realmente una imagen (la extensión y el content-type se pueden falsear).
    const stored = await savePhoto(group.id, buffer);

    const photo = await prisma.photo.create({
      data: {
        groupId: group.id,
        provider: stored.provider,
        storageKey: stored.storageKey,
        thumbKey: stored.thumbKey,
        contentType: stored.contentType,
        sizeBytes: stored.sizeBytes,
        uploaderName: uploaderName ?? null,
      },
      select: { id: true, createdAt: true, uploaderName: true },
    });

    return {
      photo: {
        id: photo.id,
        uploaderName: photo.uploaderName,
        createdAt: photo.createdAt.toISOString(),
      },
    };
  });
}
