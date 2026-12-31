"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, ImageOff, Trash2, X } from "lucide-react";

import { EmptyState } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { PhotoDTO } from "@/lib/types";

/**
 * Mosaico de fotos: la primera, la más reciente, sale en grande. Se usa tanto en la galería pública (sin poder borrar)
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
  // Las que este navegador no sabe mostrar: el HEIC solo se ve en Safari.
  const [unreadable, setUnreadable] = useState<ReadonlySet<string>>(new Set());
  const markUnreadable = (id: string) =>
    setUnreadable((current) => new Set(current).add(id));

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
      <EmptyState
        title="Todavía no hay fotos"
        description="Las que se suban con el enlace aparecerán aquí."
      />
    );
  }

  return (
    <>
      <ul className="grid grid-cols-3 gap-1.5 overflow-hidden rounded-2xl sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-8">
        {photos.map((photo) => (
          <li
            key={photo.id}
            className="group relative first:col-span-2 first:row-span-2"
          >
            <button
              type="button"
              onClick={() => setZoomed(photo)}
              className="block h-full w-full overflow-hidden bg-surface-2 focus-visible:-outline-offset-2"
              aria-label={`Ver foto${photo.uploaderName ? ` de ${photo.uploaderName}` : ""}`}
            >
              {/*
                La cuadrícula pide la miniatura (~50 KB), no el original
                (2-4 MB): con 150 fotos es la diferencia entre unos megas y
                medio giga para quien abre el enlace con datos móviles. El
                original solo se descarga al ampliar una foto concreta.
              */}
              {unreadable.has(photo.id) ? (
                <span className="grid aspect-square h-full w-full place-items-center text-muted">
                  <ImageOff className="h-6 w-6" aria-hidden="true" />
                </span>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/fotos/${photo.id}?size=thumb`}
                  alt={
                    photo.uploaderName
                      ? `Foto subida por ${photo.uploaderName}`
                      : "Foto del grupo"
                  }
                  loading="lazy"
                  decoding="async"
                  onError={() => markUnreadable(photo.id)}
                  className="aspect-square h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
              )}
            </button>

            {canDelete ? (
              <button
                type="button"
                onClick={() => onDelete(photo.id)}
                disabled={deletingId === photo.id}
                aria-label="Borrar foto"
                title="Borrar foto"
                className="absolute right-1.5 top-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>

      {error ? (
        <p role="alert" className="mt-2 text-sm font-medium text-bad">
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
            {unreadable.has(zoomed.id) ? (
              <div className="rounded-2xl bg-[#141a29] px-6 py-12 text-center text-white">
                <p>Este navegador no puede mostrar esta foto (HEIC, de iPhone o Samsung).</p>
                <a
                  href={`/api/fotos/${zoomed.id}`}
                  className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white/15 px-5 font-semibold"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Descargarla
                </a>
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/fotos/${zoomed.id}`}
                alt="Foto ampliada"
                onError={() => markUnreadable(zoomed.id)}
                className="mx-auto max-h-[80dvh] w-auto rounded-2xl object-contain"
              />
            )}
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
                    className="inline-flex min-h-10 items-center gap-2 rounded-full bg-red-600 px-4 font-semibold disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Eliminar
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setZoomed(null)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white/15 px-4 font-semibold"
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
