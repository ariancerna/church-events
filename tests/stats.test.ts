import { describe, expect, it } from "vitest";

import { computeStats, sumStats } from "@/lib/stats";

/**
 * Los números que ve el admin: cuánto se ha recaudado, cuánto falta y cuánta
 * gente ya llegó. Si esto se equivoca, se toman decisiones con datos falsos.
 */

const member = (
  paymentStatus: "PAID" | "PARTIAL" | "UNPAID",
  amountPaid: number,
  checkedIn = false,
) => ({ paymentStatus, amountPaid, checkedIn });

describe("resumen de un grupo", () => {
  it("cuenta por estado y suma lo recaudado", () => {
    const stats = computeStats(
      [member("PAID", 80), member("PARTIAL", 40), member("UNPAID", 0)],
      80,
    );

    expect(stats.totalMembers).toBe(3);
    expect(stats.paid).toBe(1);
    expect(stats.partial).toBe(1);
    expect(stats.unpaid).toBe(1);
    expect(stats.collected).toBe(120);
  });

  it("calcula lo esperado y lo que falta", () => {
    const stats = computeStats([member("PAID", 80), member("UNPAID", 0)], 80);
    expect(stats.expected).toBe(160);
    expect(stats.pending).toBe(80);
  });

  it("sin costo por persona, lo esperado y lo pendiente quedan en null", () => {
    const stats = computeStats([member("PAID", 50)], null);
    expect(stats.expected).toBeNull();
    expect(stats.pending).toBeNull();
    expect(stats.collected).toBe(50);
  });

  it("si se recaudó de más, lo pendiente es 0 y nunca negativo", () => {
    const stats = computeStats([member("PAID", 100)], 80);
    expect(stats.pending).toBe(0);
  });

  it("cuenta los que ya hicieron check-in", () => {
    const stats = computeStats(
      [member("PAID", 80, true), member("PAID", 80, true), member("UNPAID", 0, false)],
      80,
    );
    expect(stats.checkedIn).toBe(2);
  });

  it("un grupo vacío da todo en cero", () => {
    const stats = computeStats([], 80);
    expect(stats.totalMembers).toBe(0);
    expect(stats.collected).toBe(0);
    expect(stats.expected).toBe(0);
  });

  it("redondea a céntimos en vez de arrastrar decimales binarios", () => {
    const stats = computeStats([member("PARTIAL", 0.1), member("PARTIAL", 0.2)], null);
    expect(stats.collected).toBe(0.3);
  });
});

describe("sumar varios grupos", () => {
  it("junta los totales de todo el evento", () => {
    const a = computeStats([member("PAID", 80), member("UNPAID", 0)], 80);
    const b = computeStats([member("PARTIAL", 40)], 80);
    const total = sumStats([a, b]);

    expect(total.totalMembers).toBe(3);
    expect(total.collected).toBe(120);
    expect(total.expected).toBe(240);
    expect(total.pending).toBe(120);
  });

  it("si ningún grupo tiene costo definido, el total tampoco", () => {
    const total = sumStats([computeStats([member("PAID", 50)], null)]);
    expect(total.expected).toBeNull();
    expect(total.pending).toBeNull();
  });

  it("basta con que un grupo tenga costo para que haya total esperado", () => {
    const total = sumStats([
      computeStats([member("PAID", 80)], 80),
      computeStats([member("PAID", 50)], null),
    ]);
    expect(total.expected).toBe(80);
  });

  it("sumar una lista vacía no revienta", () => {
    const total = sumStats([]);
    expect(total.totalMembers).toBe(0);
    expect(total.collected).toBe(0);
  });
});
