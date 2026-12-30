import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PhotoGrid } from "@/components/photo-grid";
import { PhotoUploader } from "@/components/photo-uploader";
import { PublicShell } from "@/components/public-shell";
import { CHURCH_NAME } from "@/lib/branding";
import { getPublicGallery } from "@/lib/data";

type Props = { params: Promise<{ uploadCode: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { uploadCode } = await params;
  const gallery = await getPublicGallery(uploadCode);
  return {
    title: gallery ? `Fotos de ${gallery.groupName} · ${CHURCH_NAME}` : "Galería",
    robots: { index: false, follow: false },
  };
}

/**
 * Página PÚBLICA de subida de fotos, sin login.
 * Solo muestra el nombre del grupo y sus fotos: ni integrantes ni pagos.
 */
export default async function PublicGalleryPage({ params }: Props) {
  const { uploadCode } = await params;
  const gallery = await getPublicGallery(uploadCode);
  if (!gallery) notFound();

  return (
    <PublicShell
      title={`Fotos de ${gallery.groupName}`}
      subtitle={gallery.eventName}
    >
      <PhotoUploader uploadCode={uploadCode} />

      <section className="mt-10">
        <h2 className="mb-4 text-2xl font-bold">
          Galería{" "}
          <span className="font-semibold text-muted">({gallery.photos.length})</span>
        </h2>
        <PhotoGrid photos={gallery.photos} />
      </section>
    </PublicShell>
  );
}
