import { describe, expect, it } from "vitest";

import { HttpError } from "@/lib/http";
import {
  canThumbnail,
  detectImage,
  makeThumbnail,
  resolveLocalPath,
  thumbKeyFor,
} from "@/lib/storage";

/**
 * Almacenamiento de fotos. Dos cosas que no pueden fallar:
 *
 *  1. Que solo entren imágenes de verdad, comprobadas por sus bytes y no por
 *     la extensión (que cualquiera puede cambiar).
 *  2. Que una clave de archivo no pueda salirse de la carpeta de subidas.
 */

// Cabeceras reales de cada formato, rellenadas hasta los 12 bytes mínimos.
const HEADERS: Record<string, number[]> = {
  jpeg: [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0],
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0],
  gif: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0],
};

function buf(bytes: number[]): Buffer {
  return Buffer.from(bytes);
}

function riffWebp(): Buffer {
  const b = Buffer.alloc(12);
  b.write("RIFF", 0, "ascii");
  b.write("WEBP", 8, "ascii");
  return b;
}

function heic(): Buffer {
  const b = Buffer.alloc(12);
  b.write("ftyp", 4, "ascii");
  b.write("heic", 8, "ascii");
  return b;
}

describe("detectar imágenes por sus bytes", () => {
  it("reconoce JPEG, PNG y GIF", () => {
    expect(detectImage(buf(HEADERS.jpeg))?.mime).toBe("image/jpeg");
    expect(detectImage(buf(HEADERS.png))?.mime).toBe("image/png");
    expect(detectImage(buf(HEADERS.gif))?.mime).toBe("image/gif");
  });

  it("reconoce WEBP y HEIC (fotos de iPhone)", () => {
    expect(detectImage(riffWebp())?.mime).toBe("image/webp");
    expect(detectImage(heic())?.mime).toBe("image/heic");
  });

  it("rechaza un ejecutable disfrazado de .jpg", () => {
    // "MZ" es la cabecera de un .exe de Windows.
    const exe = Buffer.alloc(64);
    exe.write("MZ", 0, "ascii");
    expect(detectImage(exe)).toBeNull();
  });

  it("rechaza texto plano y archivos demasiado cortos", () => {
    expect(detectImage(Buffer.from("esto es un texto cualquiera"))).toBeNull();
    expect(detectImage(Buffer.from([0xff, 0xd8]))).toBeNull();
    expect(detectImage(Buffer.alloc(0))).toBeNull();
  });

  it("un RIFF que no es WEBP no pasa", () => {
    const b = Buffer.alloc(12);
    b.write("RIFF", 0, "ascii");
    b.write("AVI ", 8, "ascii");
    expect(detectImage(b)).toBeNull();
  });
});

describe("rutas de archivo dentro de la carpeta de subidas", () => {
  it("acepta una clave normal", () => {
    expect(() => resolveLocalPath("grupos/g1/abc123.jpg")).not.toThrow();
  });

  it("bloquea el salto de directorio", () => {
    for (const key of [
      "../../etc/passwd",
      "grupos/../../secreto.txt",
      "grupos/g1/../../../.env",
    ]) {
      expect(() => resolveLocalPath(key)).toThrow(HttpError);
    }
  });

  it("bloquea rutas absolutas y caracteres raros", () => {
    for (const key of ["/etc/passwd", "grupos/g1/foto;rm -rf.jpg", "grupos/g1/foto\0.jpg"]) {
      expect(() => resolveLocalPath(key)).toThrow(HttpError);
    }
  });
});

describe("miniaturas", () => {
  it("la clave de la miniatura se deriva del original", () => {
    expect(thumbKeyFor("grupos/g1/abc.jpg")).toBe("grupos/g1/abc_thumb.webp");
    expect(thumbKeyFor("grupos/g1/abc.jpeg")).toBe("grupos/g1/abc_thumb.webp");
  });

  it("es estable: la misma foto da siempre la misma clave", () => {
    expect(thumbKeyFor("grupos/g1/abc.png")).toBe(thumbKeyFor("grupos/g1/abc.png"));
  });

  it("sabe qué formatos puede redimensionar", () => {
    expect(canThumbnail("image/jpeg")).toBe(true);
    expect(canThumbnail("image/png")).toBe(true);
    // El HEIC del iPhone no: se guarda igual y se muestra el original.
    expect(canThumbnail("image/heic")).toBe(false);
  });

  it("un archivo que no es imagen no revienta: devuelve null", async () => {
    expect(await makeThumbnail(Buffer.from("esto no es una imagen"))).toBeNull();
  });

  it("reduce de verdad una foto grande", async () => {
    const sharp = (await import("sharp")).default;

    // Una foto tipo celular: 3000x2000 con ruido, para que no se comprima a
    // casi nada por ser un color plano.
    const noise = Buffer.alloc(3000 * 2000 * 3);
    for (let i = 0; i < noise.length; i++) noise[i] = (i * 7919) % 256;
    const original = await sharp(noise, {
      raw: { width: 3000, height: 2000, channels: 3 },
    })
      .jpeg({ quality: 90 })
      .toBuffer();

    const thumb = await makeThumbnail(original);
    expect(thumb).not.toBeNull();

    const meta = await sharp(thumb!).metadata();
    expect(meta.width).toBe(480);
    expect(meta.format).toBe("webp");
    // Lo que motivó todo esto: la miniatura tiene que pesar una fracción.
    expect(thumb!.length).toBeLessThan(original.length / 4);
  });

  it("no agranda una foto que ya es más chica que la miniatura", async () => {
    const sharp = (await import("sharp")).default;
    const small = await sharp({
      create: { width: 200, height: 150, channels: 3, background: "#1b6b32" },
    })
      .png()
      .toBuffer();

    const meta = await sharp((await makeThumbnail(small))!).metadata();
    expect(meta.width).toBe(200);
  });
});
