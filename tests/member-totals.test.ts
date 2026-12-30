import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";

import { foldTotals, type TotalsRow } from "@/lib/member-totals";
import { computeStats, statsFromTotals } from "@/lib/stats";

/**
 * Los totales ya no los cuenta la app sino Postgres. Lo que se prueba aquí es
 * que, cuente quien cuente, el resumen sale igual que con `computeStats`.
 * La consulta de verdad se prueba contra un Postgres real en tests/db.
 */

type Member = {
  groupId: string;
  paymentStatus: "PAID" | "PARTIAL" | "UNPAID";
  amountPaid: number;
  checkedIn: boolean;
};

/** Lo mismo que hace `GROUP BY groupId, paymentStatus, checkedIn`. */
function groupByLikePostgres(members: Member[]): TotalsRow[] {
  const rows = new Map<string, TotalsRow>();
  for (const m of members) {
    const key = `${m.groupId}|${m.paymentStatus}|${m.checkedIn}`;
    const row = rows.get(key) ?? {
      groupId: m.groupId,
      paymentStatus: m.paymentStatus,
      checkedIn: m.checkedIn,
      _count: { _all: 0 },
      _sum: { amountPaid: new Prisma.Decimal(0) },
    };
    row._count._all++;
    row._sum.amountPaid = (row._sum.amountPaid as Prisma.Decimal).plus(m.amountPaid);
    rows.set(key, row);
  }
  return [...rows.values()];
}

/** Aleatorio con semilla: si algo falla, falla siempre igual. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const STATUSES = ["PAID", "PARTIAL", "UNPAID"] as const;

describe("totales contados por la base", () => {
  it("dan el mismo resumen que contar integrante por integrante", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const next = random(seed);
      const groups = ["a", "b", "c"];
      const members: Member[] = Array.from({ length: Math.floor(next() * 60) }, () => ({
        groupId: groups[Math.floor(next() * groups.length)],
        paymentStatus: STATUSES[Math.floor(next() * 3)],
        amountPaid: Math.floor(next() * 20000) / 100,
        checkedIn: next() < 0.5,
      }));
      const fee = next() < 0.2 ? null : Math.floor(next() * 15000) / 100;
      const totals = foldTotals(groupByLikePostgres(members));

      for (const groupId of groups) {
        expect(statsFromTotals(totals.get(groupId), fee), `semilla ${seed}`).toEqual(
          computeStats(members.filter((m) => m.groupId === groupId), fee),
        );
      }
    }
  });

  it("un grupo sin integrantes no sale en la consulta y su resumen es todo cero", () => {
    expect(foldTotals([]).get("vacio")).toBeUndefined();
    expect(statsFromTotals(undefined, 80)).toEqual(computeStats([], 80));
    expect(statsFromTotals(undefined, null)).toEqual(computeStats([], null));
  });

  it("no mezcla los integrantes de un grupo con los de otro", () => {
    const totals = foldTotals([
      { groupId: "a", paymentStatus: "PAID", checkedIn: true, _count: { _all: 2 }, _sum: { amountPaid: "160" } },
      { groupId: "a", paymentStatus: "PAID", checkedIn: false, _count: { _all: 1 }, _sum: { amountPaid: "80" } },
      { groupId: "b", paymentStatus: "UNPAID", checkedIn: false, _count: { _all: 4 }, _sum: { amountPaid: null } },
    ]);
    expect(totals.get("a")).toEqual({ paid: 3, partial: 0, unpaid: 0, collected: 240, checkedIn: 2 });
    expect(totals.get("b")).toEqual({ paid: 0, partial: 0, unpaid: 4, collected: 0, checkedIn: 0 });
  });
});
