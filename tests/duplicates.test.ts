import { describe, expect, it } from "vitest";

import {
  duplicateMessage,
  findDuplicate,
  normalizeName,
  type ExistingMember,
} from "@/lib/duplicates";

/**
 * Detección de integrantes repetidos: lo que evita que "Juan Pérez" quede
 * inscrito dos veces y descuadre el conteo y lo recaudado.
 */

describe("normalizar nombres", () => {
  it("ignora mayúsculas y espacios de sobra", () => {
    expect(normalizeName("  JUAN   pérez ")).toBe("juan perez");
  });

  it("ignora las tildes: la misma persona anotada de dos formas", () => {
    expect(normalizeName("José Gómez")).toBe(normalizeName("Jose Gomez"));
    expect(normalizeName("María")).toBe("maria");
  });

  it("trata los guiones y puntos como espacios", () => {
    expect(normalizeName("José-Luis Gómez")).toBe("jose luis gomez");
    expect(normalizeName("Ana M. Torres")).toBe("ana m torres");
  });

  it("un nombre en blanco se normaliza a cadena vacía", () => {
    expect(normalizeName("   ")).toBe("");
  });

  it("NO junta nombres que son distintos de verdad", () => {
    expect(normalizeName("Juan Pérez")).not.toBe(normalizeName("Juan Pérez Díaz"));
    expect(normalizeName("Ana")).not.toBe(normalizeName("Ana Torres"));
  });
});

describe("buscar repetidos", () => {
  const existing: ExistingMember[] = [
    { id: "m1", name: "Juan Pérez", groupId: "g-aguilas", groupName: "Águilas" },
    { id: "m2", name: "Ana Torres", groupId: "g-lobos", groupName: "Lobos" },
  ];

  it("encuentra el repetido dentro del mismo grupo", () => {
    const match = findDuplicate("juan perez", "g-aguilas", existing);
    expect(match?.sameGroup).toBe(true);
    expect(match?.member.id).toBe("m1");
  });

  it("encuentra a la persona inscrita en otro grupo del mismo evento", () => {
    const match = findDuplicate("Ana Torres", "g-aguilas", existing);
    expect(match?.sameGroup).toBe(false);
    expect(match?.member.groupName).toBe("Lobos");
  });

  it("detecta el repetido aunque cambien las tildes y las mayúsculas", () => {
    expect(findDuplicate("JOSE", "g-aguilas", [
      { id: "m3", name: "José", groupId: "g-aguilas", groupName: "Águilas" },
    ])).not.toBeNull();
  });

  it("no marca a alguien que no está", () => {
    expect(findDuplicate("Pedro Ruiz", "g-aguilas", existing)).toBeNull();
  });

  it("con la lista vacía no hay repetidos", () => {
    expect(findDuplicate("Juan Pérez", "g-aguilas", [])).toBeNull();
  });

  it("un nombre en blanco no dispara el aviso", () => {
    expect(findDuplicate("   ", "g-aguilas", existing)).toBeNull();
  });

  it("si está en varios grupos, avisa primero del propio", () => {
    const match = findDuplicate("Juan Pérez", "g-lobos", [
      ...existing,
      { id: "m9", name: "Juan Perez", groupId: "g-lobos", groupName: "Lobos" },
    ]);
    expect(match?.sameGroup).toBe(true);
    expect(match?.member.id).toBe("m9");
  });
});

describe("mensaje del aviso", () => {
  const member = {
    id: "m1",
    name: "Juan Pérez",
    groupId: "g-aguilas",
    groupName: "Águilas",
  };

  it("nombra a la persona cuando ya está en este grupo", () => {
    const text = duplicateMessage({ member, sameGroup: true });
    expect(text).toContain("Juan Pérez");
    expect(text).toContain("este grupo");
  });

  it("nombra el otro grupo cuando está en otro", () => {
    const text = duplicateMessage({ member, sameGroup: false });
    expect(text).toContain("Águilas");
  });
});
