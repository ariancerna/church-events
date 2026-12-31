import { api } from "@/lib/api-client";

/**
 * Subida de fotos desde el navegador.
 *
 * Una foto de celular pesa entre 3 y 12 MB, y Vercel corta las peticiones en
 * 4,5 MB. Así que se reduce aquí, antes de subirla: además gasta mucho menos de
 * los datos móviles de quien está en el campamento. Al volver a dibujarla se
 * pierde lo que el celular guarda dentro del archivo, incluido el lugar exacto
 * donde se tomó, que en fotos de menores conviene que no viaje.
 */

/** Lo que se manda por la app, con margen para el resto del formulario. */
const MAX_REQUEST_BYTES = 4 * 1024 * 1024;
/** El tope del servidor (MAX_PHOTO_BYTES en lib/storage.ts). */
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/** De mejor a peor. Casi todas caben a la primera, con 1 o 2 MB. */
const SIZES = [
  { side: 2560, quality: 0.85 },
  { side: 2048, quality: 0.8 },
  { side: 1600, quality: 0.7 },
];

export async function uploadPhoto(
  uploadCode: string,
  file: File,
  uploaderName: string,
): Promise<void> {
  const photo = (await shrinkPhoto(file)) ?? file;

  if (photo.size <= MAX_REQUEST_BYTES) {
    return sendThroughApp(uploadCode, photo, uploaderName);
  }
  if (photo.size > MAX_PHOTO_BYTES) {
    throw new Error(
      `"${file.name}" pesa más de 10 MB y este navegador no puede reducirla.`,
    );
  }
  return sendDirectly(uploadCode, photo, uploaderName);
}

/**
 * La foto en JPG y más chica, o null si este navegador no sabe abrirla (pasa con
 * el HEIC fuera de Safari). Los GIF se dejan igual: perderían la animación.
 */
async function shrinkPhoto(file: File): Promise<Blob | null> {
  if (file.type === "image/gif") return null;

  const image = await openImage(file);
  if (!image) return null;

  try {
    for (const { side, quality } of SIZES) {
      const blob = await redraw(image, side, quality);
      if (!blob) return null;
      if (blob.size <= MAX_REQUEST_BYTES) return blob;
    }
    return null;
  } finally {
    if (image instanceof ImageBitmap) image.close();
  }
}

/** Abre la imagen ya girada según lo que anotó la cámara. */
async function openImage(file: File): Promise<ImageBitmap | HTMLImageElement | null> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Hay navegadores que abren en <img> formatos que lo de arriba rechaza.
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function redraw(
  image: ImageBitmap | HTMLImageElement,
  side: number,
  quality: number,
): Promise<Blob | null> {
  const [width, height] =
    image instanceof HTMLImageElement
      ? [image.naturalWidth, image.naturalHeight]
      : [image.width, image.height];
  const scale = Math.min(1, side / Math.max(width, height));

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) return Promise.resolve(null);

  // El JPG no tiene transparencia: sin esto, un PNG recortado saldría en negro.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

async function sendThroughApp(uploadCode: string, photo: Blob, uploaderName: string) {
  const body = new FormData();
  body.append("file", photo, "foto");
  if (uploaderName) body.append("uploaderName", uploaderName);

  const response = await fetch(`/api/galeria/${uploadCode}`, { method: "POST", body });
  if (response.ok) return;
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  throw new Error(data.error ?? "No se pudo subir la foto.");
}

/** Para lo que no se pudo reducir: del celular al almacenamiento, sin escala. */
async function sendDirectly(uploadCode: string, photo: Blob, uploaderName: string) {
  const url = `/api/galeria/${uploadCode}/directa`;
  const { upload } = await api<{ upload: { url: string; key: string } | null }>(url, {
    method: "POST",
  });
  // Sin bucket (en desarrollo) tampoco hay tope por petición.
  if (!upload) return sendThroughApp(uploadCode, photo, uploaderName);

  const sent = await fetch(upload.url, {
    method: "PUT",
    // Hay celulares que no le ponen tipo a sus HEIC. Es solo una etiqueta: lo que
    // es de verdad lo comprueba el servidor mirando el contenido.
    headers: { "Content-Type": photo.type || "image/heic" },
    body: photo,
  }).catch(() => null);
  if (!sent?.ok) throw new Error("No se pudo subir la foto. Revisa tu conexión.");

  await api(url, { method: "PUT", body: { key: upload.key, uploaderName } });
}
