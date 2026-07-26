import { describe, expect, it, vi } from "vitest";

import { isPaymentChange, recordPaymentChange, sameMoney } from "@/lib/payment-log";

/**
 * Bitácora de pagos. Dos garantías que se prueban aquí:
 *
 *  1. Que se registre TODO cambio de dinero (si no, la bitácora no sirve).
 *  2. Que NO se registre lo que no es dinero, para que el registro siga siendo
 *     legible y no se llene de ruido al corregir un teléfono.
 */

const actor = {
  id: "u-admin",
  name: "Admin",
  username: "admin",
  role: "ADMIN" as const,
};

const member = {
  id: "m1",
  name: "Juan Pérez",
  groupId: "g1",
  groupName: "Águilas",
  eventId: "e1",
  eventName: "Campamento",
};

describe("qué cuenta como cambio de dinero", () => {
  const before = { status: "UNPAID" as const, amount: 0 };

  it("cambiar el monto sí", () => {
    expect(isPaymentChange(before, { amount: 80 })).toBe(true);
  });

  it("cambiar el estado sí", () => {
    expect(isPaymentChange(before, { status: "PAID" })).toBe(true);
  });

  it("no tocar ninguno de los dos, no", () => {
    expect(isPaymentChange(before, {})).toBe(false);
  });

  it("reenviar el mismo monto y el mismo estado, no", () => {
    expect(isPaymentChange(before, { amount: 0, status: "UNPAID" })).toBe(false);
  });

  it("80 y 80.00 son el mismo monto: no ensucia la bitácora", () => {
    const paid = { status: "PAID" as const, amount: 80 };
    expect(isPaymentChange(paid, { amount: 80.0 })).toBe(false);
    expect(isPaymentChange(paid, { amount: 80.004 })).toBe(false);
  });

  it("un céntimo de diferencia sí se registra", () => {
    expect(isPaymentChange({ status: "PAID", amount: 80 }, { amount: 80.01 })).toBe(true);
  });

  it("bajar el monto se registra igual que subirlo", () => {
    expect(isPaymentChange({ status: "PAID", amount: 80 }, { amount: 0 })).toBe(true);
  });
});

describe("comparación de montos", () => {
  it("tolera la imprecisión de los decimales", () => {
    expect(sameMoney(0.1 + 0.2, 0.3)).toBe(true);
    expect(sameMoney(80, 80)).toBe(true);
  });

  it("distingue montos realmente distintos", () => {
    expect(sameMoney(80, 79.99)).toBe(false);
    expect(sameMoney(0, 100)).toBe(false);
  });
});

describe("línea que se guarda", () => {
  function fakeTx() {
    const create = vi.fn().mockResolvedValue({});
    return { tx: { paymentLog: { create } } as never, create };
  }

  it("guarda quién, sobre quién, de cuánto a cuánto", async () => {
    const { tx, create } = fakeTx();

    await recordPaymentChange(tx, {
      actor,
      member,
      action: "UPDATE",
      before: { status: "UNPAID", amount: 0 },
      after: { status: "PAID", amount: 80 },
    });

    expect(create).toHaveBeenCalledOnce();
    expect(create.mock.calls[0][0].data).toMatchObject({
      actorId: "u-admin",
      actorUsername: "admin",
      actorRole: "ADMIN",
      memberName: "Juan Pérez",
      groupName: "Águilas",
      eventName: "Campamento",
      action: "UPDATE",
      previousStatus: "UNPAID",
      previousAmount: 0,
      newStatus: "PAID",
      newAmount: 80,
    });
  });

  it("al eliminar a alguien, el estado nuevo queda vacío", async () => {
    const { tx, create } = fakeTx();

    await recordPaymentChange(tx, {
      actor,
      member,
      action: "DELETE",
      before: { status: "PAID", amount: 80 },
      after: null,
    });

    expect(create.mock.calls[0][0].data).toMatchObject({
      action: "DELETE",
      previousAmount: 80,
      newStatus: null,
      newAmount: null,
    });
  });

  it("copia los nombres, no solo los ids: la línea sobrevive al borrado", async () => {
    const { tx, create } = fakeTx();

    await recordPaymentChange(tx, {
      actor,
      member,
      action: "DELETE",
      before: { status: "PAID", amount: 80 },
      after: null,
    });

    const { data } = create.mock.calls[0][0];
    for (const field of ["actorName", "actorUsername", "memberName", "groupName", "eventName"]) {
      expect(data[field]).toBeTruthy();
    }
  });

  it("si el usuario no tiene nombre, se guarda su usuario", async () => {
    const { tx, create } = fakeTx();

    await recordPaymentChange(tx, {
      actor: { ...actor, name: null },
      member,
      action: "UPDATE",
      before: { status: "UNPAID", amount: 0 },
      after: { status: "PAID", amount: 80 },
    });

    expect(create.mock.calls[0][0].data.actorName).toBe("admin");
  });
});
