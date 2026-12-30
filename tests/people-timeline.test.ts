import { describe, expect, it } from "vitest";

import { formatTime } from "@/lib/format";
import { firstName, initials } from "@/lib/people";
import { amountChange, groupByDay } from "@/lib/timeline";

describe("iniciales", () => {
  it("usa las dos primeras palabras que dicen algo", () => {
    expect(initials("Juan Pérez García")).toBe("JP");
    expect(initials("María de la Cruz")).toBe("MC");
    expect(initials("  ángel  ")).toBe("Á");
  });

  it("nunca se queda vacío", () => {
    expect(initials("")).toBe("?");
    expect(initials("123")).toBe("?");
    expect(initials("de la")).toBe("DL");
  });

  it("saluda por el nombre de pila", () => {
    expect(firstName("Lucía Ramos")).toBe("Lucía");
  });
});

describe("movimientos por día", () => {
  const now = new Date("2026-08-14T17:00:00Z"); // mediodía en Lima
  const at = (createdAt: string) => ({ createdAt });

  it("los junta por el día de Perú, no por el del servidor", () => {
    const days = groupByDay(
      [
        at("2026-08-14T15:00:00Z"),
        at("2026-08-14T05:30:00Z"), // 0:30 del 14 en Lima
        at("2026-08-14T03:00:00Z"), // 22:00 del 13 en Lima
        at("2026-08-10T15:00:00Z"),
      ],
      now,
    );
    expect(days.map((d) => [d.label, d.entries.length])).toEqual([
      ["Hoy", 2],
      ["Ayer", 1],
      ["Lunes, 10 de agosto de 2026", 1],
    ]);
  });

  it("la hora también es la de Perú", () => {
    expect(formatTime("2026-08-14T03:05:00Z")).toMatch(/^10:05/);
  });
});

describe("cuánto cambió un pago", () => {
  it("lo dice en positivo y con la dirección aparte", () => {
    expect(amountChange(0, 80)).toEqual({ direction: "up", amount: 80 });
    expect(amountChange(80, 30.5)).toEqual({ direction: "down", amount: 49.5 });
    expect(amountChange(null, 40)).toEqual({ direction: "up", amount: 40 });
  });

  it("no inventa céntimos ni cambios donde no los hay", () => {
    expect(amountChange(80, 80.1)).toEqual({ direction: "up", amount: 0.1 });
    expect(amountChange(40, 40)).toEqual({ direction: "same", amount: 0 });
  });
});
