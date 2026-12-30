import { describe, expect, it } from "vitest";

import { mergeMembers, sameStats, upsertMember } from "@/lib/members-state";
import { parseAmount, statusForAmount } from "@/lib/payment-rules";
import { computeStats } from "@/lib/stats";
import type { MemberDTO } from "@/lib/types";

const member = (id: string, minute: number, extra: Partial<MemberDTO> = {}): MemberDTO => ({
  id,
  name: id,
  phone: null,
  emergencyContactName: null,
  emergencyContactPhone: null,
  paymentStatus: "UNPAID",
  amountPaid: 0,
  notes: null,
  checkedIn: false,
  checkedInAt: null,
  updatedAt: new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString(),
  ...extra,
});
const none = { added: new Set<string>(), removed: new Set<string>() };
const ids = (list: MemberDTO[]) => list.map((m) => m.id);

describe("lista confirmada de integrantes", () => {
  it("una respuesta que llega tarde no pisa a la más nueva", () => {
    const now = [member("ana", 5, { amountPaid: 80 })];
    expect(upsertMember(now, member("ana", 3, { amountPaid: 40 }))[0].amountPaid).toBe(80);
    expect(upsertMember(now, member("ana", 6, { amountPaid: 90 }))[0].amountPaid).toBe(90);
  });

  it("alguien recién inscrito entra en su sitio alfabético", () => {
    const list = [member("ana", 0), member("luis", 0)];
    expect(ids(upsertMember(list, member("juan", 1)))).toEqual(["ana", "juan", "luis"]);
  });

  it("al refrescar entra lo que cambiaron otros, sin perder lo guardado después", () => {
    const merged = mergeMembers(
      [member("ana", 9, { amountPaid: 80 }), member("juan", 1), member("eva", 1)],
      [member("ana", 2), member("juan", 4, { checkedIn: true }), member("luis", 4)],
      none,
    );
    expect(ids(merged)).toEqual(["ana", "juan", "luis"]);
    expect(merged[0].amountPaid).toBe(80);
    expect(merged[1].checkedIn).toBe(true);
  });

  it("un refresco viejo no borra al recién inscrito ni revive al eliminado", () => {
    const merged = mergeMembers(
      [member("ana", 1), member("nuevo", 9)],
      [member("ana", 1), member("eliminado", 1)],
      { added: new Set(["nuevo"]), removed: new Set(["eliminado"]) },
    );
    expect(ids(merged)).toEqual(["ana", "nuevo"]);
  });
});

describe("comparación de totales", () => {
  const list = [member("ana", 0, { paymentStatus: "PARTIAL", amountPaid: 0.1 + 0.2 })];
  it("ignora la imprecisión de los decimales pero no un céntimo", () => {
    const stats = computeStats(list, 80);
    expect(sameStats(stats, { ...stats, collected: 0.1 + 0.2 })).toBe(true);
    expect(sameStats(stats, { ...stats, collected: 0.31 })).toBe(false);
    expect(sameStats(stats, { ...stats, checkedIn: 1 })).toBe(false);
  });
  it("distingue tener costo definido de no tenerlo", () => {
    expect(sameStats(computeStats([], 80), computeStats([], null))).toBe(false);
    expect(sameStats(computeStats([], null), computeStats([], null))).toBe(true);
  });
});

describe("casilla del monto", () => {
  it("vacía o a medias no es cero: no hay nada que guardar", () => {
    for (const text of ["", "  ", "-", "-5", "abc"]) expect(parseAmount(text)).toBeNull();
  });
  it("acepta coma o punto, y el cero escrito a propósito", () => {
    expect(parseAmount("40,50")).toBe(40.5);
    expect(parseAmount("40.50")).toBe(40.5);
    expect(parseAmount("0")).toBe(0);
  });
  it("deduce el estado solo si el evento tiene costo", () => {
    expect([80, 90, 40, 0].map((n) => statusForAmount(n, 80))).toEqual(["PAID", "PAID", "PARTIAL", "UNPAID"]);
    expect(statusForAmount(80, null)).toBeUndefined();
    expect(statusForAmount(80, 0)).toBeUndefined();
  });
});
