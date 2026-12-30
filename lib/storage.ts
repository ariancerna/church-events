import "server-only";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";

import { HttpError } from "@/lib/http";
import { newToken } from "@/lib/tokens";

/**
 * Almacenamiento de fotos con dos modos, elegidos por variables de entorno:
 *
 *   - Sin credenciales S3  -> "local": los archivos van a UPLOADS_DIR, en el
 *     disco. Funciona sin abrir ninguna cuenta; pensado para desarrollo.
 *   - Con credenciales S3  -> "s3": Cloudflare R2, Backblaze B2 o cualquier
 *     servicio compatible con S3. No ocupa disco del servidor.
 *
 * Para migrar de uno a otro basta con rellenar el .env: cada foto recuerda en
 * qué proveedor quedó guardada, así que las viejas se siguen sirviendo bien.
 */

const S3_BUCKET = process.env.S3_BUCKET;
const S3_ENDPOINT = process.env.S3_ENDPOINT;
const S3_ACCESS_KEY_ID = process.env.S3_ACCESS_KEY_ID;
const S3_SECRET_ACCESS_KEY = process.env.S3_SECRET_ACCESS_KEY;
const S3_REGION = process.env.S3_REGION || "auto";

export const usingS3 = Boolean(
  S3_BUCKET && S3_ENDPOINT && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY,
);

export const UPLOADS_DIR =
  process.env.UPLOADS_DIR || path.join(process.cwd(), "uploads");

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Ancho de la miniatura que se sirve en la cuadrícula de la galería. 480px
 * cubre una celda de la cuadrícula incluso en pantallas retina, y deja cada
 * archivo en unos 40-60 KB en vez de los 2-4 MB del original: una galería de
 * 150 fotos pasa de ~450 MB a ~8 MB para quien la abre con datos móviles.
 */
export const THUMB_WIDTH = 480;
const THUMB_QUALITY = 72;
export const THUMB_CONTENT_TYPE = "image/webp";

/**
 * Formatos que sharp sabe redimensionar en su compilación precompilada. El
 * HEIC del iPhone queda fuera (hace falta libheif, que no viene incluida), así
 * que esas fotos se guardan y se muestran en su tamaño original.
 */
const THUMBNAILABLE = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export function canThumbnail(contentType: string): boolean {
  return THUMBNAILABLE.has(contentType);
}

export type StorageProvider = "local" | "s3";

// --- Validación real del archivo -------------------------------------------

/**
 * Comprueba que el archivo sea de verdad una imagen mirando sus primeros bytes
 * (número mágico), no la extensión ni el content-type que manda el navegador:
 * ambos se pueden falsificar para colar un archivo ejecutable.
 */
export function detectImage(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mime: "image/png", ext: "png" };
  }
  // GIF: "GIF8"
  if (buffer.subarray(0, 4).toString("ascii") === "GIF8") {
    return { mime: "image/gif", ext: "gif" };
  }
  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  // HEIC/HEIF (fotos de iPhone): "....ftyp" + marca
  if (buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buffer.subarray(8, 12).toString("ascii");
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) {
      return { mime: "image/heic", ext: "heic" };
    }
  }
  return null;
}

// --- API del módulo ---------------------------------------------------------

export type SavedPhoto = {
  provider: StorageProvider;
  storageKey: string;
  /** null si el formato no se pudo redimensionar (ver `makeThumbnail`). */
  thumbKey: string | null;
  contentType: string;
  sizeBytes: number;
};

/**
 * Genera la miniatura. Devuelve null en vez de fallar: una foto sin miniatura
 * se sigue viendo (se cae de vuelta al original), así que no tiene sentido
 * rechazar la subida por esto. El caso real es el HEIC del iPhone, que las
 * versiones precompiladas de sharp no saben decodificar.
 */
export async function makeThumbnail(buffer: Buffer): Promise<Buffer | null> {
  try {
    const sharp = (await import("sharp")).default;
    return await sharp(buffer, { failOn: "none" })
      // `rotate()` sin argumentos aplica la orientación del EXIF: sin esto las
      // fotos verticales del celular salen acostadas en la cuadrícula.
      .rotate()
      .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
      .webp({ quality: THUMB_QUALITY })
      .toBuffer();
  } catch (error) {
    console.warn("[storage] no se pudo generar la miniatura:", error);
    return null;
  }
}

export async function savePhoto(
  groupId: string,
  buffer: Buffer,
): Promise<SavedPhoto> {
  const image = detectImage(buffer);
  if (!image) {
    throw new HttpError(
      400,
      "El archivo no es una imagen válida (solo JPG, PNG, WEBP, GIF o HEIC).",
    );
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    throw new HttpError(413, "La imagen pesa más de 10 MB.");
  }

  const storageKey = `grupos/${groupId}/${newToken(16)}.${image.ext}`;

  const thumb = canThumbnail(image.mime) ? await makeThumbnail(buffer) : null;
  const thumbKey = thumb ? thumbKeyFor(storageKey) : null;

  await putObject(storageKey, buffer, image.mime);
  if (thumb && thumbKey) await putObject(thumbKey, thumb, THUMB_CONTENT_TYPE);

  return {
    provider: usingS3 ? "s3" : "local",
    storageKey,
    thumbKey,
    contentType: image.mime,
    sizeBytes: buffer.length,
  };
}

/**
 * Genera la miniatura de una foto que ya estaba subida y devuelve su clave.
 *
 * Sirve para las fotos anteriores a esta función: la primera vez que alguien
 * abre esa galería se crea la miniatura y a partir de ahí ya está. Es
 * idempotente —la clave se deriva del original, así que dos peticiones a la vez
 * escriben el mismo archivo— y por eso no necesita bloqueo.
 */
export async function generateThumbnailFor(
  provider: string,
  storageKey: string,
): Promise<string | null> {
  const original = await readPhoto(provider, storageKey);
  const buffer =
    original.kind === "buffer"
      ? original.buffer
      : Buffer.from(await (await fetch(original.url)).arrayBuffer());

  const thumb = await makeThumbnail(buffer);
  if (!thumb) return null;

  const thumbKey = thumbKeyFor(storageKey);
  await putObject(thumbKey, thumb, THUMB_CONTENT_TYPE);
  return thumbKey;
}

/** Clave de la miniatura de un original: `a/b/xyz.jpg` -> `a/b/xyz_thumb.webp`. */
export function thumbKeyFor(storageKey: string): string {
  return `${storageKey.replace(/\.[^./]+$/, "")}_thumb.webp`;
}

/** Devuelve el archivo (local) o una URL temporal a la que redirigir (s3). */
export async function readPhoto(
  provider: string,
  storageKey: string,
): Promise<{ kind: "buffer"; buffer: Buffer } | { kind: "redirect"; url: string }> {
  if (provider === "s3") {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    const client = await getS3Client();
    const url = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: S3_BUCKET, Key: storageKey }),
      { expiresIn: 60 * 60 }, // 1 hora
    );
    return { kind: "redirect", url };
  }

  const buffer = await readFile(resolveLocalPath(storageKey));
  return { kind: "buffer", buffer };
}

/** Borra el original y, si existe, su miniatura. */
export async function deletePhoto(
  provider: string,
  storageKey: string,
  thumbKey?: string | null,
) {
  for (const key of [storageKey, thumbKey]) {
    if (!key) continue;
    try {
      if (provider === "s3") {
        const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
        const client = await getS3Client();
        await client.send(
          new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key }),
        );
        continue;
      }
      await unlink(resolveLocalPath(key));
    } catch (error) {
      // Si el archivo ya no está, la fila de la base igual debe poder borrarse.
      console.warn("[storage] no se pudo borrar el archivo:", error);
    }
  }
}

// --- Internos ---------------------------------------------------------------

/** Escribe un archivo en el destino configurado (disco o bucket). */
async function putObject(key: string, body: Buffer, contentType: string) {
  if (usingS3) {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    return;
  }

  const target = resolveLocalPath(key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, body);
}

let s3ClientPromise: Promise<import("@aws-sdk/client-s3").S3Client> | null = null;

async function getS3Client() {
  if (!s3ClientPromise) {
    s3ClientPromise = (async () => {
      const { S3Client } = await import("@aws-sdk/client-s3");
      return new S3Client({
        region: S3_REGION,
        endpoint: S3_ENDPOINT,
        credentials: {
          accessKeyId: S3_ACCESS_KEY_ID!,
          secretAccessKey: S3_SECRET_ACCESS_KEY!,
        },
      });
    })();
  }
  return s3ClientPromise;
}

/**
 * Convierte una clave en una ruta dentro de UPLOADS_DIR, asegurándose de que
 * no se escape del directorio (defensa contra "../../etc/passwd").
 *
 * Se exporta únicamente para poder probarlo (ver `tests/storage.test.ts`).
 */
export function resolveLocalPath(storageKey: string): string {
  if (!/^[A-Za-z0-9/_.-]+$/.test(storageKey) || storageKey.includes("..")) {
    throw new HttpError(400, "Ruta de archivo inválida.");
  }
  const base = path.resolve(UPLOADS_DIR);
  const target = path.resolve(base, storageKey);
  if (!target.startsWith(base + path.sep)) {
    throw new HttpError(400, "Ruta de archivo inválida.");
  }
  return target;
}
