import { describe, expect, it } from "vitest";

import {
  countdown,
  daysUntil,
  eventDay,
  formatEventDate,
  splitEvents,
  todayAtChurch,
} from "@/lib/event-date";

/**
 * La fecha de un evento se guarda como medianoche UTC. Leída con la hora de
 * Perú sale el día anterior, y un papá llegaría un día antes al campamento.
 */
const AUG_14 = "2026-08-14T00:00:00.000Z";
const on = (day: string) => Date.parse(`${day}T00:00:00Z`);

describe("fecha del evento", () => {
  it("es el día que se escribió, esté donde esté el servidor", () => {
    expect(formatEventDate(AUG_14)).toBe("14 de agosto de 2026");
    expect(eventDay(AUG_14)).toEqual({ day: "14", month: "ago" });
  });

  it("dice que no hay fecha cuando no la hay", () => {
    expect(formatEventDate(null)).toBe("Sin fecha");
    expect(countdown(null)).toBeNull();
  });
});

describe("cuánto falta", () => {
  it("usa el día de Perú, que va por detrás del UTC", () => {
    // Las 9 de la noche del 13 en Lima ya son las 2 de la mañana del 14 en UTC.
    expect(todayAtChurch(new Date("2026-08-14T02:00:00Z"))).toBe(on("2026-08-13"));
    expect(todayAtChurch(new Date("2026-08-14T06:00:00Z"))).toBe(on("2026-08-14"));
  });

  it("cuenta los días y los dice con palabras", () => {
    expect(countdown(AUG_14, on("2026-08-02"))).toBe("Faltan 12 días");
    expect(countdown(AUG_14, on("2026-08-13"))).toBe("Es mañana");
    expect(countdown(AUG_14, on("2026-08-14"))).toBe("Es hoy");
    expect(countdown(AUG_14, on("2026-08-15"))).toBeNull();
    expect(daysUntil(AUG_14, on("2026-08-15"))).toBe(-1);
  });
});

describe("orden de los eventos", () => {
  const event = (id: string, date: string | null, isArchived = false) => ({
    id,
    date: date && `${date}T00:00:00.000Z`,
    isArchived,
  });
  const today = on("2026-08-10");
  const ids = (list: { id: string }[]) => list.map((e) => e.id);

  it("pone delante el más cercano y separa los que ya pasaron", () => {
    const { next, upcoming, past } = splitEvents(
      [
        event("lejano", "2026-12-01"),
        event("cercano", "2026-08-14"),
        event("sin fecha", null),
        event("viejo", "2026-01-10"),
        event("reciente", "2026-08-09"),
        event("archivado", "2026-09-01", true),
      ],
      today,
    );
    expect(next?.id).toBe("cercano");
    expect(ids(upcoming)).toEqual(["lejano", "sin fecha"]);
    expect(ids(past)).toEqual(["archivado", "reciente", "viejo"]);
  });

  it("el evento de hoy todavía no ha pasado", () => {
    expect(splitEvents([event("hoy", "2026-08-10")], today).next?.id).toBe("hoy");
  });

  it("sin fechas no hay ninguno que destacar", () => {
    const { next, upcoming } = splitEvents([event("a", null), event("b", null)], today);
    expect(next).toBeNull();
    expect(ids(upcoming)).toEqual(["a", "b"]);
  });
});
