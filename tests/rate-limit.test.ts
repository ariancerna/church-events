import { describe, expect, it } from "vitest";

import { HttpError } from "@/lib/http";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";

/**
 * El limitador es la única protección de las páginas públicas y del login, y
 * todo él se apoya en `clientIp`. Si esa función se puede engañar con una
 * cabecera, el limitador entero deja de existir: basta con mandar una IP
 * distinta en cada petición para estrenar contador cada vez.
 */

const headers = (values: Record<string, string>) => new Headers(values);

describe("de quién es la petición", () => {
  it("se queda con X-Real-IP, que la pone el proxy", () => {
    expect(clientIp(headers({ "x-real-ip": "203.0.113.7" }))).toBe("203.0.113.7");
  });

  it("NO se cree la IP que se inventa quien llama", () => {
    // Un proxy puede AÑADIR al X-Forwarded-For que traiga la petición: la primera
    // entrada la eligió el cliente. Aquí dice ser 1.2.3.4 y no lo es.
    const ip = clientIp(
      headers({
        "x-real-ip": "203.0.113.7",
        "x-forwarded-for": "1.2.3.4, 203.0.113.7",
      }),
    );
    expect(ip).toBe("203.0.113.7");
  });

  it("sin X-Real-IP, del forwarded toma la última entrada (la del proxy)", () => {
    expect(clientIp(headers({ "x-forwarded-for": "1.2.3.4, 203.0.113.7" }))).toBe(
      "203.0.113.7",
    );
  });

  it("una sola entrada en el forwarded se usa tal cual", () => {
    expect(clientIp(headers({ "x-forwarded-for": "203.0.113.7" }))).toBe("203.0.113.7");
  });

  it("sin ninguna cabecera devuelve algo, no revienta", () => {
    expect(clientIp(headers({}))).toBe("desconocida");
  });

  it("aguanta espacios y entradas vacías", () => {
    expect(clientIp(headers({ "x-forwarded-for": " 1.2.3.4 ,  , 203.0.113.7 " }))).toBe(
      "203.0.113.7",
    );
    expect(clientIp(headers({ "x-forwarded-for": "  " }))).toBe("desconocida");
  });
});

describe("el limitador", () => {
  const opciones = { limit: 3, windowMs: 60_000, message: "Demasiados intentos." };
  /** Clave única por prueba: el contador vive en un Map compartido del módulo. */
  const key = () => `prueba:${Math.random()}`;

  it("deja pasar hasta el tope y corta con un 429", () => {
    const k = key();
    for (let i = 0; i < 3; i++) expect(() => enforceRateLimit(k, opciones)).not.toThrow();

    try {
      enforceRateLimit(k, opciones);
      throw new Error("debió lanzar");
    } catch (error) {
      expect(error).toBeInstanceOf(HttpError);
      expect((error as HttpError).status).toBe(429);
      expect((error as HttpError).message).toBe("Demasiados intentos.");
    }
  });

  it("cada clave lleva su propia cuenta", () => {
    const a = key();
    const b = key();
    for (let i = 0; i < 3; i++) enforceRateLimit(a, opciones);

    // `a` está agotada, pero `b` no ha gastado nada.
    expect(() => enforceRateLimit(a, opciones)).toThrow();
    expect(() => enforceRateLimit(b, opciones)).not.toThrow();
  });

  it("olvida los intentos viejos al pasar la ventana", () => {
    const k = key();
    for (let i = 0; i < 3; i++) enforceRateLimit(k, { ...opciones, windowMs: 0 });
    // Con una ventana de 0 ms nada cuenta como reciente: siempre hay sitio.
    expect(() => enforceRateLimit(k, { ...opciones, windowMs: 0 })).not.toThrow();
  });
});
