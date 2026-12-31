import { NextResponse } from "next/server";

import { HttpError, handleApi, requireGroupAccess } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import {
  PHOTO_LINK_CACHE_SECONDS,
  THUMB_CONTENT_TYPE,
  canThumbnail,
  deletePhoto,
  generateThumbnailFor,
  readPhoto,
} from "@/lib/storage";

type Params = { params: Promise<{ id: string }> };

const wantsThumb = (request: Request) =>
  new URL(request.url).searchParams.get("size") === "thumb";

/**
 * Sirve el archivo de una foto.
 *
 * Con `?size=thumb` devuelve la miniatura, que es lo que pide la cuadrícula de
 * la galería. Si esa foto no tiene miniatura (subida antes de que existieran, o
 * un HEIC que no se pudo redimensionar) cae de vuelta al original, para que la
 * galería nunca muestre huecos.
 *
 * Es público a propósito: la página de galería (que no pide login) tiene que
 * poder mostrar las imágenes. El id es un cuid no adivinable y las fotos de un
 * campamento no son información sensible; aun así, nunca se expone junto a
 * ellas ningún dato de pagos ni de integrantes.
 */
export async function GET(request: Request, { params }: Params) {
  const { id } = await params;

  const photo = await prisma.photo.findUnique({
    where: { id },
    select: {
      provider: true,
      storageKey: true,
      thumbKey: true,
      contentType: true,
    },
  });
  if (!photo) {
    return NextResponse.json({ error: "La foto no existe." }, { status: 404 });
  }

  let thumbKey = photo.thumbKey;

  // Foto anterior a las miniaturas: se genera ahora, una sola vez, y queda
  // guardada para las siguientes visitas. Si falla se sigue con el original.
  if (
    !thumbKey &&
    wantsThumb(request) &&
    canThumbnail(photo.contentType)
  ) {
    try {
      thumbKey = await generateThumbnailFor(photo.provider, photo.storageKey);
      if (thumbKey) {
        await prisma.photo.update({ where: { id }, data: { thumbKey } });
      }
    } catch (error) {
      console.warn("[fotos] no se pudo generar la miniatura al vuelo:", error);
      thumbKey = null;
    }
  }

  const serveThumb = Boolean(thumbKey) && wantsThumb(request);
  const key = serveThumb ? thumbKey! : photo.storageKey;
  const contentType = serveThumb ? THUMB_CONTENT_TYPE : photo.contentType;

  try {
    const result = await readPhoto(photo.provider, key);
    if (result.kind === "redirect") {
      return NextResponse.redirect(result.url, {
        status: 307,
        // La galería pide decenas de miniaturas a la vez. Guardar la redirección
        // un rato evita firmar la misma foto para cada visita. Se guarda el
        // enlace, no la foto: al borrarla, el enlace deja de funcionar.
        headers: {
          "Cache-Control": `public, max-age=${PHOTO_LINK_CACHE_SECONDS}, s-maxage=${PHOTO_LINK_CACHE_SECONDS}`,
        },
      });
    }
    return new NextResponse(new Uint8Array(result.buffer), {
      headers: {
        "Content-Type": contentType,
        // El archivo nunca cambia: se puede cachear con tranquilidad.
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    console.error("[fotos]", error);
    return NextResponse.json(
      { error: "No se pudo leer la imagen." },
      { status: 500 },
    );
  }
}

/** Borrar una foto: admin o el líder del grupo (el pastor solo mira). */
export async function DELETE(_request: Request, { params }: Params) {
  return handleApi(async () => {
    const { id } = await params;

    const photo = await prisma.photo.findUnique({
      where: { id },
      select: {
        id: true,
        groupId: true,
        provider: true,
        storageKey: true,
        thumbKey: true,
      },
    });
    if (!photo) throw new HttpError(404, "La foto no existe.");

    await requireGroupAccess(photo.groupId, "write");

    await prisma.photo.delete({ where: { id } });
    await deletePhoto(photo.provider, photo.storageKey, photo.thumbKey);

    return { ok: true };
  });
}
