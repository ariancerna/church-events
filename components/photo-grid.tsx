"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ImageOff, Trash2, X } from "lucide-react";

import { api } from "@/lib/api-client";
import type { PhotoDTO } from "@/lib/types";

/**
 * Cuadrícula de fotos. Se usa tanto en la galería pública (sin poder borrar)
 * como en los paneles del líder y del admin (con botón de eliminar).
 */
export function PhotoGrid({
  photos,
  canDelete = false,
}: {
  photos: PhotoDTO[];
  canDelete?: boolean;
}) {
  const router = useRouter();
  const [zoomed, setZoomed] = useState<PhotoDTO | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onDelete(id: string) {
    setDeletingId(id);
    setError(null);
    try {
      await api(`/api/fotos/${id}`, { method: "DELETE" });
      setZoomed(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo eliminar la foto.");
    } finally {
      setDeletingId(null);
    }
  }

  if (photos.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <ImageOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        Todavía no hay fotos. ¡Sé el primero en subir una!
      </p>
    );
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
        {photos.map((photo) => (
          <li key={photo.id} className="group relative">
            <button
              type="button"
              onClick={() => setZoomed(photo)}
              className="block w-full overflow-hidden rounded-lg border border-line bg-surface-2"
              aria-label={`Ver foto${photo.uploaderName ? ` de ${photo.uploaderName}` : ""}`}
            >
              {/*
                La cuadrícula pide la miniatura (~50 KB), no el original
                (2-4 MB): con 150 fotos es la diferencia entre unos megas y
                medio giga para quien abre el enlace con datos móviles. El
                original solo se descarga al ampliar una foto concreta.
              */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/fotos/${photo.id}?size=thumb`}
                alt={
                  photo.uploaderName
                    ? `Foto subida por ${photo.uploaderName}`
                    : "Foto del grupo"
                }
                loading="lazy"
                decoding="async"
                className="aspect-square w-full object-cover transition group-hover:scale-105"
              />
            </button>

            {canDelete ? (
              <button
                type="button"
                onClick={() => onDelete(photo.id)}
                disabled={deletingId === photo.id}
                aria-label="Borrar foto"
                title="Borrar foto"
                className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-md bg-black/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>

      {error ? (
        <p className="mt-2 text-sm font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : null}

      {zoomed ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setZoomed(null)}
          role="presentation"
        >
          <div className="max-h-full w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/fotos/${zoomed.id}`}
              alt="Foto ampliada"
              className="mx-auto max-h-[80dvh] w-auto rounded-lg object-contain"
            />
            <div className="mt-3 flex items-center justify-between gap-3 text-sm text-white">
              <span>
                {zoomed.uploaderName ? `Subida por ${zoomed.uploaderName}` : "Foto"}
              </span>
              <div className="flex gap-2">
                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => onDelete(zoomed.id)}
                    disabled={deletingId === zoomed.id}
                    className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3 py-2 font-semibold disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Eliminar
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setZoomed(null)}
                  className="inline-flex items-center gap-2 rounded-lg bg-white/15 px-3 py-2 font-semibold"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
