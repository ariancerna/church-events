import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { newToken } from "@/lib/tokens";
import { createGroup, createUser, emptyDatabase } from "./helpers";

/**
 * Nada de la base se puede leer por la Data API de Supabase (ver la migración
 * `cerrar_la_data_api`). Si agregas una tabla y esto falla, a su migración le
 * falta `ALTER TABLE "..." ENABLE ROW LEVEL SECURITY`.
 */

beforeAll(async () => {
  await emptyDatabase();
  await createUser("admin", "ADMIN");
  const event = await prisma.event.create({
    data: { name: "Campamento", publicCode: newToken() },
  });
  await createGroup(event.id, "Águilas", [{ name: "Ana" }]);
});

afterAll(emptyDatabase);

describe("la Data API no puede leer nada", () => {
  it("todas las tablas tienen RLS y ninguna tiene políticas", async () => {
    const open = await prisma.$queryRaw<{ tabla: string }[]>`
      SELECT c.relname AS tabla FROM pg_class c
      WHERE c.relnamespace = current_schema()::regnamespace
        AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity`;
    expect(open.map((t) => t.tabla)).toEqual([]);

    const policies = await prisma.$queryRaw<unknown[]>`
      SELECT 1 FROM pg_policies WHERE schemaname = current_schema()`;
    expect(policies).toHaveLength(0);
  });

  it("un rol ajeno no ve filas ni teniendo todos los permisos", async () => {
    // Todo dentro de una transacción que se deshace: el rol no llega a quedar.
    const undo = new Error("deshacer");
    let seen: { usuarios: number; integrantes: number } | undefined;

    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRaw`CREATE ROLE prueba_ajeno`;
        await tx.$executeRaw`GRANT prueba_ajeno TO CURRENT_USER`;
        await tx.$executeRaw`GRANT USAGE ON SCHEMA public TO prueba_ajeno`;
        await tx.$executeRaw`GRANT ALL ON ALL TABLES IN SCHEMA public TO prueba_ajeno`;
        await tx.$executeRaw`SET LOCAL ROLE prueba_ajeno`;
        [seen] = await tx.$queryRaw<{ usuarios: number; integrantes: number }[]>`
          SELECT (SELECT count(*)::int FROM "User") AS usuarios,
                 (SELECT count(*)::int FROM "Member") AS integrantes`;
        throw undo;
      })
      .catch((error: unknown) => {
        if (error !== undo) throw error;
      });

    expect(seen).toEqual({ usuarios: 0, integrantes: 0 });
  });

  it("la app, que entra como dueña, lo sigue viendo todo", async () => {
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.member.count()).toBe(1);
  });
});
