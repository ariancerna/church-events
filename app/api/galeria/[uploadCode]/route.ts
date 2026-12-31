import { addPhoto, findGalleryGroupId, limitUploads } from "@/lib/gallery";
import { HttpError, handleApi } from "@/lib/guards";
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
    await limitUploads(request);
    const groupId = await findGalleryGroupId(uploadCode);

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

    // savePhoto vuelve a comprobar el tamaño y verifica por los bytes que sea
    // realmente una imagen (la extensión y el content-type se pueden falsear).
    const stored = await savePhoto(groupId, Buffer.from(await file.arrayBuffer()));
    return addPhoto(groupId, stored, uploaderName);
  });
}
