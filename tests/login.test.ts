import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * El límite de intentos del login, probado contra el Auth.js de verdad.
 *
 * Al login se llega por dos caminos: el formulario de /login y la ruta pública
 * /api/auth/callback/credentials. El límite vivía solo en el formulario, así que
 * llamando a la ruta se podían probar contraseñas sin tope. Estos casos usan la
 * ruta, que es la que quedaba abierta: si alguien vuelve a sacar el límite de
 * `authorize`, fallan.
 *
 * Solo se simula Prisma. "Llegó a buscar al usuario" equivale a "se dejó pasar
 * el intento", porque el límite se aplica justo antes. La cuenta de verdad, en
 * Postgres, se prueba en tests/db/rate-limit.test.ts.
 */

vi.stubEnv("AUTH_SECRET", "secreto-solo-para-pruebas");
vi.stubEnv("AUTH_TRUST_HOST", "true");

const findUnique = vi.fn();
/** Hace de tabla `RateLimit`: cuántas veces se ha usado cada clave. */
const hits = new Map<string, number>();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: (args: unknown) => findUnique(args) },
    $queryRaw: async (_sql: TemplateStringsArray, key: string) => {
      hits.set(key, (hits.get(key) ?? 0) + 1);
      return [{ hits: hits.get(key) }];
    },
    $executeRaw: async () => 0,
  },
}));

// Sin bcrypt real: 12 rondas por intento harían lenta la prueba.
const compare = vi.fn();
vi.mock("bcryptjs", () => ({
  default: { compare: (...args: unknown[]) => compare(...args) },
}));

const { handlers } = await import("@/auth");

const BASE = "http://localhost:3000";

/** Un intento directo contra la ruta de Auth.js, como lo haría un script. */
async function attempt(ip: string, identifier: string, password = "mala") {
  const csrf = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  const cookie = csrf.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

  const response = await handlers.POST(
    new NextRequest(`${BASE}/api/auth/callback/credentials`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "x-real-ip": ip,
        cookie,
      },
      body: new URLSearchParams({ csrfToken, identifier, password }),
    }),
  );

  const location = new URL(response.headers.get("location") ?? BASE);
  return {
    code: location.searchParams.get("code"),
    session: response.headers
      .getSetCookie()
      .some((c) => /session-token=[^;]+/.test(c)),
  };
}

/** IP nueva en cada prueba: los contadores se comparten en todo el proceso. */
let next = 1;
const newIp = () => `203.0.113.${next++}`;

const ADMIN = {
  id: "u-admin",
  name: "Admin",
  username: "admin",
  password: "hash",
  role: "ADMIN",
  active: true,
};

beforeEach(() => {
  // Auth.js escribe en el log cada intento fallido; aquí todos lo son.
  vi.spyOn(console, "error").mockImplementation(() => {});
  findUnique.mockReset().mockResolvedValue(ADMIN);
  compare.mockReset().mockResolvedValue(false);
});

describe("la ruta de Auth.js respeta el límite de intentos", () => {
  it("corta al noveno intento contra la misma cuenta, antes de buscarla", async () => {
    const ip = newIp();
    for (let i = 0; i < 8; i++) {
      expect((await attempt(ip, "admin")).code).toBe("credentials");
    }
    expect(findUnique).toHaveBeenCalledTimes(8);

    expect((await attempt(ip, "admin")).code).toBe("demasiados_intentos");
    expect(findUnique).toHaveBeenCalledTimes(8);
    expect(compare).toHaveBeenCalledTimes(8);
  });

  it("ya bloqueado, ni la contraseña correcta entra", async () => {
    const ip = newIp();
    for (let i = 0; i < 8; i++) await attempt(ip, "admin");

    compare.mockResolvedValue(true);
    const result = await attempt(ip, "admin", "la-buena");
    expect(result).toEqual({ code: "demasiados_intentos", session: false });
  });

  it("no se esquiva cambiando mayúsculas o espacios", async () => {
    const ip = newIp();
    const variants = ["admin", "ADMIN", " admin ", "Admin"];
    for (let i = 0; i < 8; i++) await attempt(ip, variants[i % variants.length]);

    expect((await attempt(ip, "aDmIn")).code).toBe("demasiados_intentos");
  });

  it("probar un usuario distinto cada vez topa con el límite por IP", async () => {
    const ip = newIp();
    for (let i = 0; i < 40; i++) await attempt(ip, `usuario${i}`);

    expect((await attempt(ip, "otro")).code).toBe("demasiados_intentos");
    expect(findUnique).toHaveBeenCalledTimes(40);
  });
});

describe("quien no abusa sigue entrando", () => {
  it("con la contraseña correcta se abre la sesión", async () => {
    compare.mockResolvedValue(true);
    expect(await attempt(newIp(), "admin", "la-buena")).toEqual({
      code: null,
      session: true,
    });
  });

  it("bloquear una cuenta no deja fuera a otra persona del mismo WiFi", async () => {
    const ip = newIp();
    for (let i = 0; i < 9; i++) await attempt(ip, "admin");

    compare.mockResolvedValue(true);
    expect((await attempt(ip, "lider.ana", "la-buena")).session).toBe(true);
  });

  it("un usuario desactivado no entra ni con la contraseña correcta", async () => {
    findUnique.mockResolvedValue({ ...ADMIN, active: false });
    compare.mockResolvedValue(true);
    expect(await attempt(newIp(), "admin", "la-buena")).toEqual({
      code: "credentials",
      session: false,
    });
  });
});
