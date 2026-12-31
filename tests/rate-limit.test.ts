import { describe, expect, it } from "vitest";

import { clientIp } from "@/lib/rate-limit";

/**
 * El limitador es la única protección de las páginas públicas y del login, y
 * todo él se apoya en `clientIp`. Si esa función se puede engañar con una
 * cabecera, el limitador entero deja de existir: basta con mandar una IP
 * distinta en cada petición para estrenar contador cada vez.
 *
 * La cuenta en sí la lleva Postgres y se prueba en tests/db/rate-limit.test.ts.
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
