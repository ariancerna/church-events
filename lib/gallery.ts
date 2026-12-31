import "server-only";

import { HttpError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import type { SavedPhoto } from "@/lib/storage";

/**
 * Lo común a las dos formas de subir una foto a la galería pública: por la app
 * (`/api/galeria/[uploadCode]`) y directa al bucket (`.../directa`).
 */

/**
 * Freno contra abuso. Va por IP y en un campamento todos comparten el WiFi, así
 * que el tope tiene que dar para que un grupo entero suba sus fotos a la vez sin
 * toparse con un 429. Se queda alto pero acotado porque el almacenamiento no es
 * infinito.
 */
export function limitUploads(request: Request) {
  return enforceRateLimit(`foto:${clientIp(request.headers)}`, {
    limit: 120,
    windowMs: 5 * 60_000,
    message: "Se han subido muchas fotos seguidas. Espera unos minutos.",
  });
}

export async function findGalleryGroupId(uploadCode: string): Promise<string> {
  const group = await prisma.group.findUnique({
    where: { uploadCode },
    select: { id: true },
  });
  if (!group) throw new HttpError(404, "Este enlace de galería no existe.");
  return group.id;
}

/** Anota en la base una foto que ya está guardada. */
export async function addPhoto(
  groupId: string,
  stored: SavedPhoto,
  uploaderName: string | null | undefined,
) {
  const photo = await prisma.photo.create({
    data: { ...stored, groupId, uploaderName: uploaderName ?? null },
    select: { id: true, createdAt: true, uploaderName: true },
  });
  return {
    photo: {
      id: photo.id,
      uploaderName: photo.uploaderName,
      createdAt: photo.createdAt.toISOString(),
    },
  };
}
