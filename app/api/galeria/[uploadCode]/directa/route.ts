import { z } from "zod";

import { addPhoto, findGalleryGroupId, limitUploads } from "@/lib/gallery";
import { handleApi } from "@/lib/guards";
import { createDirectUpload, savePendingPhoto } from "@/lib/storage";
import { parseBody, readJson, uploaderNameSchema } from "@/lib/validation";

type Params = { params: Promise<{ uploadCode: string }> };

/**
 * Subida directa al bucket, para las fotos que no caben en una petición (ver
 * `createDirectUpload`). Es igual de PÚBLICA que la otra, con la misma barrera.
 */

/** Paso 1: pedir permiso. `upload` es null cuando las fotos van al disco. */
export async function POST(request: Request, { params }: Params) {
  return handleApi(async () => {
    const { uploadCode } = await params;
    await limitUploads(request);
    const groupId = await findGalleryGroupId(uploadCode);
    return { upload: await createDirectUpload(groupId) };
  });
}

const doneSchema = z.object({
  key: z.string().max(200),
  uploaderName: uploaderNameSchema,
});

/** Paso 2: ya se subió. Se revisa, se guarda en su sitio y se anota. */
export async function PUT(request: Request, { params }: Params) {
  return handleApi(async () => {
    const { uploadCode } = await params;
    await limitUploads(request);
    const groupId = await findGalleryGroupId(uploadCode);
    const { key, uploaderName } = parseBody(doneSchema, await readJson(request));
    return addPhoto(groupId, await savePendingPhoto(groupId, key), uploaderName);
  });
}
