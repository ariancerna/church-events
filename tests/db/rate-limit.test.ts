import { beforeEach, describe, expect, it } from "vitest";

import { HttpError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";

/**
 * El contador de intentos contra Postgres de verdad. Lo que importa aquí no se
 * puede simular: que muchos intentos A LA VEZ no se cuelen por el mismo hueco.
 */

const RULE = { limit: 5, windowMs: 60_000, message: "Demasiados intentos." };

const use = (key: string, rule = RULE) =>
  enforceRateLimit(key, rule).then(
    () => "pasa",
    (error: unknown) => {
      if (error instanceof HttpError && error.status === 429) return "tope";
      throw error;
    },
  );

/** Simula que pasó el tiempo: la ventana de todas las cuentas ya terminó. */
const expireAll = () =>
  prisma.rateLimit.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

beforeEach(async () => {
  await prisma.rateLimit.deleteMany();
});

describe("el tope de intentos", () => {
  it("deja pasar hasta el tope y después responde 429 con su mensaje", async () => {
    for (let i = 0; i < 5; i++) expect(await use("login:a")).toBe("pasa");

    await expect(enforceRateLimit("login:a", RULE)).rejects.toMatchObject({
      status: 429,
      message: "Demasiados intentos.",
    });
  });

  it("con 60 intentos a la vez pasan exactamente los permitidos", async () => {
    const results = await Promise.all(
      Array.from({ length: 60 }, () => use("login:a", { ...RULE, limit: 8 })),
    );
    expect(results.filter((r) => r === "pasa")).toHaveLength(8);
  });

  it("cada clave lleva su propia cuenta", async () => {
    for (let i = 0; i < 6; i++) await use("login:a");
    expect(await use("login:a")).toBe("tope");
    expect(await use("login:b")).toBe("pasa");
  });

  it("al terminar la ventana se empieza de cero", async () => {
    for (let i = 0; i < 6; i++) await use("login:a");
    await expireAll();

    for (let i = 0; i < 5; i++) expect(await use("login:a")).toBe("pasa");
    expect(await use("login:a")).toBe("tope");
  });

  it("seguir insistiendo no alarga el bloqueo", async () => {
    await use("login:a");
    const before = await prisma.rateLimit.findFirstOrThrow();
    for (let i = 0; i < 10; i++) await use("login:a");

    const after = await prisma.rateLimit.findFirstOrThrow();
    expect(after.expiresAt).toEqual(before.expiresAt);
  });

  it("la ventana dura lo que se pidió", async () => {
    await use("login:a", { ...RULE, windowMs: 5 * 60_000 });
    const { expiresAt } = await prisma.rateLimit.findFirstOrThrow();
    expect(Math.abs(expiresAt.getTime() - Date.now() - 5 * 60_000)).toBeLessThan(5000);
  });
});

describe("lo que queda en la base", () => {
  it("no guarda ni la IP ni lo que la persona escribió", async () => {
    await use("login:203.0.113.7:mi-clave-por-error");
    const { key } = await prisma.rateLimit.findFirstOrThrow();
    expect(key).toMatch(/^login:[\w-]{43}$/);
  });

  it("borra las cuentas vencidas al abrir una nueva", async () => {
    for (const key of ["voto:a", "voto:b", "voto:c"]) await use(key);
    await expireAll();

    await use("voto:d");
    expect(await prisma.rateLimit.count()).toBe(1);
  });
});
