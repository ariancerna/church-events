import { beforeAll, describe, expect, it } from "vitest";

import {
  getAllGroupSummaries,
  getEventDetail,
  getEventsForLeader,
  getEventSummaries,
} from "@/lib/data";
import { prisma } from "@/lib/prisma";
import type { Stats } from "@/lib/types";

import { createGroup, createUser, emptyDatabase } from "./helpers";

/**
 * Los totales que suma Postgres, comparados con contar los mismos integrantes
 * uno a uno. El cálculo de referencia está escrito aparte, en céntimos enteros
 * y sin usar nada de lib/stats.ts: si las dos partes compartieran un error, la
 * prueba no lo vería.
 */

const STATUSES = ["PAID", "PARTIAL", "UNPAID"] as const;

let seed = 20261229;
const next = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = (n: number) => Math.floor(next() * n);

let leaderId = "";

beforeAll(async () => {
  await emptyDatabase();
  const leaders = [
    await createUser("lider-uno", "LEADER"),
    await createUser("lider-dos", "LEADER"),
  ];
  leaderId = leaders[0].id;

  for (let e = 0; e < 8; e++) {
    const event = await prisma.event.create({
      data: {
        name: `Evento ${e}`,
        eventType: e % 2 ? "Campamento" : "Retiro",
        isArchived: e % 4 === 3,
        feeAmount: e % 3 === 0 ? null : (pick(15000) + 1) / 100,
        publicCode: `publico-${e}`,
      },
    });
    // El primer evento se queda sin grupos, y siempre hay algún grupo vacío.
    for (let g = 0; g < e; g++) {
      await createGroup(
        event.id,
        `Grupo ${e}.${g}`,
        Array.from({ length: g === 0 ? 0 : pick(25) }, (_, i) => ({
          name: `Persona ${i}`,
          paymentStatus: STATUSES[pick(3)],
          amountPaid: pick(20000) / 100,
          checkedIn: pick(2) === 1,
        })),
        [leaders[0].id, leaders[1].id, null][g % 3],
      );
    }
  }
});

type Row = { status: string; cents: number; checkedIn: boolean };

function reference(groups: Row[][], feeCents: number | null): Stats {
  const all = groups.flat();
  const count = (status: string) => all.filter((m) => m.status === status).length;
  const cents = (rows: Row[]) => rows.reduce((sum, m) => sum + m.cents, 0);
  return {
    totalMembers: all.length,
    paid: count("PAID"),
    partial: count("PARTIAL"),
    unpaid: count("UNPAID"),
    collected: cents(all) / 100,
    checkedIn: all.filter((m) => m.checkedIn).length,
    expected: feeCents == null ? null : (feeCents * all.length) / 100,
    // Grupo a grupo: lo que a uno le sobra no tapa lo que a otro le falta.
    pending:
      feeCents == null
        ? null
        : groups.reduce(
            (sum, g) => sum + Math.max(feeCents * g.length - cents(g), 0),
            0,
          ) / 100,
  };
}

const toCents = (value: unknown) => Math.round(Number(value) * 100);

async function loadEverything() {
  const events = await prisma.event.findMany({
    include: { groups: { include: { members: true } } },
  });
  return events.map((event) => ({
    ...event,
    feeCents: event.feeAmount == null ? null : toCents(event.feeAmount),
    groups: event.groups.map((g) => ({
      ...g,
      rows: g.members.map((m) => ({
        status: m.paymentStatus,
        cents: toCents(m.amountPaid),
        checkedIn: m.checkedIn,
      })),
    })),
  }));
}

describe("totales sumados por Postgres", () => {
  it("el listado de eventos, con y sin filtros", async () => {
    const all = await loadEverything();
    for (const filters of [
      { includeArchived: true },
      {},
      { eventType: "Retiro" },
      { includeArchived: true, eventType: "Campamento" },
    ]) {
      const expected = all
        .filter((e) => filters.includeArchived || !e.isArchived)
        .filter((e) => !filters.eventType || e.eventType === filters.eventType);
      const summaries = await getEventSummaries(filters);

      expect(summaries.map((s) => s.id).sort()).toEqual(expected.map((e) => e.id).sort());
      for (const event of expected) {
        const summary = summaries.find((s) => s.id === event.id);
        expect(summary?.groupCount).toBe(event.groups.length);
        // Un evento sin grupos no tiene nada que esperar: se comprueba aparte.
        if (event.groups.length === 0) continue;
        expect(summary?.stats, event.name).toEqual(
          reference(event.groups.map((g) => g.rows), event.feeCents),
        );
      }
    }
  });

  it("el detalle de cada evento y de cada uno de sus grupos", async () => {
    for (const event of await loadEverything()) {
      const detail = await getEventDetail(event.id);
      expect(detail?.groups).toHaveLength(event.groups.length);
      for (const group of event.groups) {
        expect(detail?.groups.find((g) => g.id === group.id)?.stats, group.name).toEqual(
          reference([group.rows], event.feeCents),
        );
      }
    }
  });

  it("la página de estadísticas, con todos los grupos", async () => {
    const summaries = await getAllGroupSummaries();
    const all = await loadEverything();
    expect(summaries).toHaveLength(all.flatMap((e) => e.groups).length);
    for (const event of all) {
      for (const group of event.groups) {
        expect(summaries.find((g) => g.id === group.id)?.stats, group.name).toEqual(
          reference([group.rows], event.feeCents),
        );
      }
    }
  });

  it("el panel del líder: solo sus grupos y con sus números", async () => {
    const events = await getEventsForLeader(leaderId);
    const mine = (await loadEverything())
      .flatMap((e) => e.groups.map((g) => ({ ...g, feeCents: e.feeCents })))
      .filter((g) => g.leaderId === leaderId);
    const shown = events.flatMap((e) => e.groups);

    expect(mine.length).toBeGreaterThan(0);
    expect(shown.map((g) => g.id).sort()).toEqual(mine.map((g) => g.id).sort());
    for (const group of mine) {
      expect(shown.find((g) => g.id === group.id)?.stats, group.name).toEqual(
        reference([group.rows], group.feeCents),
      );
    }
  });

  it("un evento que no existe da null", async () => {
    expect(await getEventDetail("no-existe")).toBeNull();
  });
});
