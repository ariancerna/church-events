import { NextResponse } from "next/server";

import { HttpError, handleApi, requireGroupAccess } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { deletePhoto, readPhoto } from "@/lib/storage";

type Params = { params: Promise<{ id: string }> };

/**
 * Sirve el archivo de una foto.
 *
 * Es público a propósito: la página de galería (que no pide login) tiene que
 * poder mostrar las imágenes. El id es un cuid no adivinable y las fotos de un
 * campamento no son información sensible; aun así, nunca se expone junto a
 * ellas ningún dato de pagos ni de integrantes.
 */
export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;

  const photo = await prisma.photo.findUnique({
    where: { id },
    select: { provider: true, storageKey: true, contentType: true },
  });
  if (!photo) {
    return NextResponse.json({ error: "La foto no existe." }, { status: 404 });
  }

  try {
    const result = await readPhoto(photo.provider, photo.storageKey);
    if (result.kind === "redirect") {
      return NextResponse.redirect(result.url, 307);
    }
    return new NextResponse(new Uint8Array(result.buffer), {
      headers: {
        "Content-Type": photo.contentType,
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
      select: { id: true, groupId: true, provider: true, storageKey: true },
    });
    if (!photo) throw new HttpError(404, "La foto no existe.");

    await requireGroupAccess(photo.groupId, "write");

    await prisma.photo.delete({ where: { id } });
    await deletePhoto(photo.provider, photo.storageKey);

    return { ok: true };
  });
}
