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
 *   - Con credenciales S3  -> "s3": un bucket privado de Supabase Storage, o de
 *     cualquier servicio compatible con S3. Es lo que usa producción.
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
 * Cuánto vale el enlace firmado de una foto. Tiene que ser bastante más que
 * PHOTO_LINK_CACHE_SECONDS, porque el enlace se reutiliza ese tiempo.
 */
const LINK_SECONDS = 2 * 60 * 60;
/** Cuánto se puede reutilizar una redirección a la foto antes de pedir otra. */
export const PHOTO_LINK_CACHE_SECONDS = 30 * 60;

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
      { expiresIn: LINK_SECONDS },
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

// --- Subida directa ---------------------------------------------------------

/**
 * Vercel no deja pasar más de 4,5 MB por petición. Las fotos llegan reducidas
 * desde el navegador (ver lib/photo-upload.ts), pero hay archivos que muchos no
 * saben abrir, como el HEIC. Esos van directo del celular al bucket:
 *
 *   1. El servidor firma un permiso para subir UN archivo a `pendientes/`.
 *   2. El celular lo sube ahí. Nada de esa carpeta se enseña a nadie.
 *   3. El servidor lo descarga, lo revisa como a cualquier otra foto, lo guarda
 *      en su sitio y borra el pendiente.
 */
const PENDING_PREFIX = "pendientes/";
/** Tiempo para subir el archivo, contando con la señal de un campamento. */
const UPLOAD_LINK_SECONDS = 15 * 60;
/** Lo que se subió y nunca se confirmó se borra pasado un día. */
const PENDING_MAX_AGE_MS = 24 * 60 * 60_000;

/** El permiso para subir un archivo grande, o null si se guarda en disco. */
export async function createDirectUpload(
  groupId: string,
): Promise<{ url: string; key: string } | null> {
  if (!usingS3) return null;
  await forgetPendingUploads();

  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
  const key = `${PENDING_PREFIX}${groupId}/${newToken(16)}`;
  const url = await getSignedUrl(
    await getS3Client(),
    new PutObjectCommand({ Bucket: S3_BUCKET, Key: key }),
    { expiresIn: UPLOAD_LINK_SECONDS },
  );
  return { url, key };
}

/** La clave la manda el navegador: solo vale si es un pendiente de ese grupo. */
export function isPendingKey(groupId: string, key: string): boolean {
  const prefix = `${PENDING_PREFIX}${groupId}/`;
  return key.startsWith(prefix) && /^[\w-]{22}$/.test(key.slice(prefix.length));
}

/** Revisa y guarda un archivo de subida directa. El pendiente se borra siempre. */
export async function savePendingPhoto(
  groupId: string,
  key: string,
): Promise<SavedPhoto> {
  if (!usingS3 || !isPendingKey(groupId, key)) {
    throw new HttpError(400, "La subida no es válida. Inténtalo otra vez.");
  }

  const { GetObjectCommand, HeadObjectCommand } = await import("@aws-sdk/client-s3");
  const client = await getS3Client();
  const target = { Bucket: S3_BUCKET, Key: key };

  let size: number;
  try {
    size = (await client.send(new HeadObjectCommand(target))).ContentLength ?? 0;
  } catch {
    throw new HttpError(404, "La foto no terminó de subir. Inténtalo otra vez.");
  }

  try {
    // Antes de descargarla: el permiso firmado no limita cuánto pesa.
    if (size > MAX_PHOTO_BYTES) {
      throw new HttpError(413, "La imagen pesa más de 10 MB.");
    }
    const { Body } = await client.send(new GetObjectCommand(target));
    return await savePhoto(groupId, Buffer.from(await Body!.transformToByteArray()));
  } finally {
    await deletePhoto("s3", key);
  }
}

/**
 * Se hace al pedir una subida nueva, que es cuando esta carpeta crece, y no con
 * una tarea programada. Si falla no importa: ya se borrarán a la siguiente.
 */
async function forgetPendingUploads() {
  try {
    const { ListObjectsV2Command } = await import("@aws-sdk/client-s3");
    const client = await getS3Client();
    const { Contents = [] } = await client.send(
      new ListObjectsV2Command({ Bucket: S3_BUCKET, Prefix: PENDING_PREFIX, MaxKeys: 100 }),
    );
    const cutoff = Date.now() - PENDING_MAX_AGE_MS;
    for (const { Key, LastModified } of Contents) {
      if (Key && LastModified && LastModified.getTime() < cutoff) {
        await deletePhoto("s3", Key);
      }
    }
  } catch (error) {
    console.warn("[storage] no se pudieron limpiar las subidas pendientes:", error);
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
        // El archivo nunca cambia, así que el celular puede guardárselo. "private"
        // para que no lo guarden copias intermedias: al borrar la foto, se borra.
        CacheControl: "private, max-age=31536000, immutable",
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
        // Supabase espera el bucket en la ruta y no como subdominio.
        forcePathStyle: true,
        // El SDK añade por su cuenta sumas de comprobación que solo entiende
        // Amazon. Así las manda únicamente cuando la operación las exige.
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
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
