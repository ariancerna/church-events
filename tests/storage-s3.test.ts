import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { startFakeS3 } from "./stubs/fake-s3";

/**
 * Las fotos en un bucket, como en producción. El SDK es el de verdad y habla con
 * un servicio S3 de mentira, así que esto comprueba lo que Supabase exige: el
 * bucket en la ruta y sin las sumas de comprobación propias de Amazon.
 */

const s3 = await startFakeS3("fotos");
vi.stubEnv("S3_ENDPOINT", s3.endpoint);
vi.stubEnv("S3_REGION", "sa-east-1");
vi.stubEnv("S3_BUCKET", "fotos");
vi.stubEnv("S3_ACCESS_KEY_ID", "clave-de-mentira");
vi.stubEnv("S3_SECRET_ACCESS_KEY", "secreto-de-mentira");

const storage = await import("@/lib/storage");
const sharp = (await import("sharp")).default;
const jpeg = await sharp({
  create: { width: 900, height: 600, channels: 3, background: "#2a6199" },
})
  .jpeg()
  .toBuffer();

/** Lo que hace el celular con el permiso que le da el servidor. */
async function uploadPending(groupId: string, body: Buffer) {
  const upload = (await storage.createDirectUpload(groupId))!;
  const response = await fetch(upload.url, {
    method: "PUT",
    headers: { "Content-Type": "image/heic" },
    body: new Uint8Array(body),
  });
  expect(response.status).toBe(200);
  return upload.key;
}

const pending = () => [...s3.objects.keys()].filter((k) => k.startsWith("pendientes/"));

beforeEach(() => {
  s3.objects.clear();
  s3.requests.length = 0;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await s3.stop();
});

describe("guardar y servir desde el bucket", () => {
  it("guarda el original y su miniatura, con el bucket en la ruta", async () => {
    const saved = await storage.savePhoto("g1", jpeg);

    expect(saved.provider).toBe("s3");
    expect([...s3.objects.keys()].sort()).toEqual([saved.storageKey, saved.thumbKey].sort());
    expect(s3.objects.get(saved.storageKey)).toMatchObject({
      body: jpeg,
      type: "image/jpeg",
      cacheControl: "private, max-age=31536000, immutable",
    });
  });

  it("no manda las sumas de comprobación que solo entiende Amazon", async () => {
    await storage.savePhoto("g1", jpeg);
    for (const { headers } of s3.requests) {
      expect(Object.keys(headers).filter((h) => h.includes("checksum"))).toEqual([]);
      expect(headers["content-encoding"]).toBeUndefined();
    }
  });

  it("entrega un enlace firmado que caduca, nunca el archivo público", async () => {
    const saved = await storage.savePhoto("g1", jpeg);
    const result = await storage.readPhoto("s3", saved.storageKey);
    if (result.kind !== "redirect") throw new Error("debía ser un enlace");

    const params = new URL(result.url).searchParams;
    expect(params.get("X-Amz-Signature")).toBeTruthy();
    // El enlace tiene que durar más que el rato que se reutiliza.
    expect(Number(params.get("X-Amz-Expires"))).toBeGreaterThan(
      2 * storage.PHOTO_LINK_CACHE_SECONDS,
    );
    expect(Buffer.from(await (await fetch(result.url)).arrayBuffer())).toEqual(jpeg);
  });

  it("al borrar se van el original y la miniatura", async () => {
    const saved = await storage.savePhoto("g1", jpeg);
    await storage.deletePhoto("s3", saved.storageKey, saved.thumbKey);
    expect(s3.objects.size).toBe(0);
  });
});

describe("subida directa", () => {
  it("la foto pasa de pendiente a su sitio", async () => {
    const key = await uploadPending("g1", jpeg);
    const saved = await storage.savePendingPhoto("g1", key);

    expect(saved.storageKey).toMatch(/^grupos\/g1\/.+\.jpg$/);
    expect(saved.contentType).toBe("image/jpeg");
    expect(pending()).toEqual([]);
  });

  it("rechaza lo que no es una imagen, diga lo que diga la etiqueta", async () => {
    const key = await uploadPending("g1", Buffer.from("MZ esto es un programa, no una foto"));
    await expect(storage.savePendingPhoto("g1", key)).rejects.toMatchObject({ status: 400 });
    expect(s3.objects.size).toBe(0);
  });

  it("rechaza más de 10 MB sin llegar a descargarla", async () => {
    const key = await uploadPending("g1", Buffer.alloc(storage.MAX_PHOTO_BYTES + 1));
    await expect(storage.savePendingPhoto("g1", key)).rejects.toMatchObject({ status: 413 });
    expect(s3.requests.some((r) => r.method === "GET" && r.path.endsWith(key))).toBe(false);
    expect(s3.objects.size).toBe(0);
  });

  it("no se puede usar para apropiarse de una foto que ya existe", async () => {
    const other = await storage.savePhoto("g2", jpeg);
    const foreign = await uploadPending("g2", jpeg);
    for (const key of [
      other.storageKey,
      foreign,
      `pendientes/g1/../../${other.storageKey}`,
      "pendientes/g1/",
      "",
    ]) {
      await expect(storage.savePendingPhoto("g1", key)).rejects.toMatchObject({ status: 400 });
    }
    expect(s3.objects.has(other.storageKey)).toBe(true);
    expect(s3.objects.has(foreign)).toBe(true);
  });

  it("avisa si la foto no terminó de subir", async () => {
    const { key } = (await storage.createDirectUpload("g1"))!;
    await expect(storage.savePendingPhoto("g1", key)).rejects.toMatchObject({ status: 404 });
  });

  it("borra las subidas abandonadas de hace más de un día, y solo esas", async () => {
    const old = await uploadPending("g1", jpeg);
    const recent = await uploadPending("g1", jpeg);
    const photo = await storage.savePhoto("g1", jpeg);
    const yesterday = new Date(Date.now() - 25 * 60 * 60_000);
    s3.objects.get(old)!.modified = yesterday;
    s3.objects.get(photo.storageKey)!.modified = yesterday;

    await storage.createDirectUpload("g2");
    expect(pending()).toEqual([recent]);
    expect(s3.objects.has(photo.storageKey)).toBe(true);
  });
});
