import { describe, expect, it } from "vitest";

import { HttpError } from "@/lib/http";
import {
  checkInSchema,
  eventCreateSchema,
  groupCreateSchema,
  manualVoteSchema,
  memberCreateSchema,
  memberUpdateSchema,
  packingListSchema,
  parseBody,
  pollCreateSchema,
  userCreateSchema,
  voteSchema,
} from "@/lib/validation";

/**
 * Validación de lo que llega por la API. Importa porque es la capa que impide
 * que un monto absurdo, un nombre vacío o una contraseña de tres letras entren
 * a la base de datos, venga de la interfaz o de una llamada hecha a mano.
 */

describe("montos de dinero", () => {
  const parse = (amountPaid: unknown) =>
    memberUpdateSchema.safeParse({ amountPaid });

  it("acepta número y texto, con punto o con coma", () => {
    expect(parse(150).data?.amountPaid).toBe(150);
    expect(parse("150").data?.amountPaid).toBe(150);
    expect(parse("150.50").data?.amountPaid).toBe(150.5);
    expect(parse("150,50").data?.amountPaid).toBe(150.5);
  });

  it("redondea a céntimos", () => {
    expect(parse("10.999").data?.amountPaid).toBe(11);
    expect(parse(33.333).data?.amountPaid).toBe(33.33);
  });

  it("vacío o nulo cuenta como 0", () => {
    expect(parse("").data?.amountPaid).toBe(0);
    expect(parse(null).data?.amountPaid).toBe(0);
  });

  it("rechaza montos negativos", () => {
    expect(parse(-1).success).toBe(false);
    expect(parse("-500").success).toBe(false);
  });

  it("rechaza montos disparatados y texto que no es número", () => {
    expect(parse(10_000_000).success).toBe(false);
    expect(parse("mil soles").success).toBe(false);
  });
});

describe("integrantes", () => {
  it("exige un nombre de al menos 2 caracteres", () => {
    expect(
      memberCreateSchema.safeParse({ groupId: "g1", name: "A" }).success,
    ).toBe(false);
    expect(
      memberCreateSchema.safeParse({ groupId: "g1", name: "Ana" }).success,
    ).toBe(true);
  });

  it("recorta espacios y convierte los campos vacíos en null", () => {
    const parsed = memberCreateSchema.parse({
      groupId: "g1",
      name: "  Juan Pérez  ",
      phone: "   ",
    });
    expect(parsed.name).toBe("Juan Pérez");
    expect(parsed.phone).toBeNull();
  });

  it("acepta el force que confirma un nombre repetido", () => {
    const parsed = memberCreateSchema.parse({
      groupId: "g1",
      name: "Juan Pérez",
      force: true,
    });
    expect(parsed.force).toBe(true);
  });

  it("al editar, el nombre no puede quedar vacío", () => {
    expect(memberUpdateSchema.safeParse({ name: "" }).success).toBe(false);
  });

  it("solo acepta los tres estados de pago", () => {
    expect(memberUpdateSchema.safeParse({ paymentStatus: "PAID" }).success).toBe(true);
    expect(memberUpdateSchema.safeParse({ paymentStatus: "REGALADO" }).success).toBe(false);
  });
});

describe("usuarios", () => {
  const base = { name: "Ana Torres", username: "ana", password: "12345678", role: "LEADER" };

  it("acepta un usuario correcto", () => {
    expect(userCreateSchema.safeParse(base).success).toBe(true);
  });

  it("exige contraseña de 8 caracteres o más", () => {
    expect(userCreateSchema.safeParse({ ...base, password: "1234567" }).success).toBe(false);
  });

  it("normaliza el usuario a minúsculas", () => {
    expect(userCreateSchema.parse({ ...base, username: "  ANA.Torres " }).username).toBe(
      "ana.torres",
    );
  });

  it("rechaza usuarios con espacios, tildes o símbolos", () => {
    for (const username of ["ana torres", "añá", "ana@casa", "a"]) {
      expect(userCreateSchema.safeParse({ ...base, username }).success).toBe(false);
    }
  });

  it("rechaza un rol inventado", () => {
    expect(userCreateSchema.safeParse({ ...base, role: "SUPERADMIN" }).success).toBe(false);
  });
});

describe("eventos y grupos", () => {
  it("el costo por persona puede quedar sin definir", () => {
    expect(eventCreateSchema.parse({ name: "Retiro" }).feeAmount).toBeNull();
  });

  it("una fecha inválida se guarda como null en vez de reventar", () => {
    expect(eventCreateSchema.parse({ name: "Retiro", date: "no es fecha" }).date).toBeNull();
  });

  it("el grupo puede quedarse sin líder", () => {
    const parsed = groupCreateSchema.parse({ eventId: "e1", name: "Águilas", leaderId: "" });
    expect(parsed.leaderId).toBeNull();
  });
});

describe("lista de qué llevar", () => {
  it("quita renglones vacíos y repetidos sin importar mayúsculas", () => {
    const { packingList } = packingListSchema.parse({
      packingList: ["Linterna", "  ", "linterna", "Bloqueador", "LINTERNA"],
    });
    expect(packingList).toEqual(["Linterna", "Bloqueador"]);
  });

  it("colapsa los espacios de más", () => {
    const { packingList } = packingListSchema.parse({
      packingList: ["Bolsa   de   dormir"],
    });
    expect(packingList).toEqual(["Bolsa de dormir"]);
  });

  it("no acepta listas interminables", () => {
    const many = Array.from({ length: 61 }, (_, i) => `cosa ${i}`);
    expect(packingListSchema.safeParse({ packingList: many }).success).toBe(false);
  });
});

describe("encuestas y votos", () => {
  it("la pregunta tiene un mínimo razonable", () => {
    expect(pollCreateSchema.safeParse({ eventId: "e1", question: "¿?" }).success).toBe(false);
    expect(
      pollCreateSchema.safeParse({ eventId: "e1", question: "¿Quién gana?" }).success,
    ).toBe(true);
  });

  it("votar exige grupo y un token de votante largo", () => {
    expect(voteSchema.safeParse({ groupId: "g1", voterToken: "corto" }).success).toBe(false);
    expect(
      voteSchema.safeParse({ groupId: "g1", voterToken: "token-de-navegador-largo" }).success,
    ).toBe(true);
  });

  it("los votos a mano suman y restan de uno en uno o de golpe", () => {
    expect(manualVoteSchema.safeParse({ groupId: "g1", delta: 1 }).success).toBe(true);
    expect(manualVoteSchema.safeParse({ groupId: "g1", delta: -1 }).success).toBe(true);
    expect(manualVoteSchema.safeParse({ groupId: "g1", delta: 25 }).success).toBe(true);
  });

  it("un delta de 0 no es una operación válida", () => {
    expect(manualVoteSchema.safeParse({ groupId: "g1", delta: 0 }).success).toBe(false);
  });

  it("los votos a mano no admiten decimales ni cifras disparatadas", () => {
    expect(manualVoteSchema.safeParse({ groupId: "g1", delta: 1.5 }).success).toBe(false);
    expect(manualVoteSchema.safeParse({ groupId: "g1", delta: 51 }).success).toBe(false);
    expect(manualVoteSchema.safeParse({ groupId: "g1", delta: -51 }).success).toBe(false);
  });

  it("los votos a mano exigen grupo", () => {
    expect(manualVoteSchema.safeParse({ groupId: "", delta: 1 }).success).toBe(false);
  });
});

describe("check-in", () => {
  it("acepta marcar por QR o por id", () => {
    expect(checkInSchema.safeParse({ qrToken: "abcdef123", checkedIn: true }).success).toBe(true);
    expect(checkInSchema.safeParse({ memberId: "m1", checkedIn: false }).success).toBe(true);
  });

  it("checkedIn es obligatorio", () => {
    expect(checkInSchema.safeParse({ memberId: "m1" }).success).toBe(false);
  });
});

describe("parseBody", () => {
  it("lanza un HttpError 400 con el mensaje en español", () => {
    try {
      parseBody(memberCreateSchema, { groupId: "g1", name: "A" });
      throw new Error("debió lanzar");
    } catch (error) {
      expect(error).toBeInstanceOf(HttpError);
      expect((error as HttpError).status).toBe(400);
      expect((error as HttpError).message).toContain("nombre");
    }
  });
});
