import { describe, expect, it } from "vitest";

import { HttpError } from "@/lib/http";
import {
  checkInSchema,
  eventCreateSchema,
  groupCreateSchema,
  groupUpdateSchema,
  eventUpdateSchema,
  manualVoteSchema,
  memberCreateSchema,
  memberUpdateSchema,
  packingListSchema,
  parseBody,
  passwordResetRequestSchema,
  passwordResetResolveSchema,
  pollCreateSchema,
  profileUpdateSchema,
  userCreateSchema,
  userUpdateSchema,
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

  it("el correo es opcional y el vacío se guarda como null", () => {
    // Null y no "": la columna es única, y dos usuarios sin correo chocarían.
    expect(userCreateSchema.parse(base).email).toBeUndefined();
    expect(userCreateSchema.parse({ ...base, email: "" }).email).toBeNull();
    expect(userCreateSchema.parse({ ...base, email: "   " }).email).toBeNull();
  });

  it("normaliza el correo a minúsculas", () => {
    // Si no, quien lo escribiera distinto al entrar no se encontraría.
    expect(userCreateSchema.parse({ ...base, email: " Ana@Correo.COM " }).email).toBe(
      "ana@correo.com",
    );
  });

  it("rechaza un correo mal escrito", () => {
    for (const email of ["ana", "ana@", "@correo.com", "ana correo.com"]) {
      expect(userCreateSchema.safeParse({ ...base, email }).success).toBe(false);
    }
  });

  it("al editar, mandar el correo vacío se lo quita a la persona", () => {
    // A diferencia de la contraseña, donde vacío significa "no la cambies".
    expect(userUpdateSchema.parse({ email: "" }).email).toBeNull();
    expect(userUpdateSchema.parse({ password: "" }).password).toBe("");
    expect(userUpdateSchema.parse({ name: "Ana Torres" }).email).toBeUndefined();
  });
});

describe("mi perfil", () => {
  const base = { name: "Ana Torres", username: "ana" };

  it("acepta cambiar solo los datos, sin tocar la contraseña", () => {
    const parsed = profileUpdateSchema.parse(base);
    expect(parsed.newPassword).toBeUndefined();
    expect(parsed.username).toBe("ana");
  });

  it("NO deja que nadie se cambie el rol ni se reactive", () => {
    // Lo importante de este esquema. Zod descarta lo que no declara, así que
    // mandar `role` a mano por la API no asciende a nadie.
    const parsed = profileUpdateSchema.parse({
      ...base,
      role: "ADMIN",
      active: true,
      id: "otro-usuario",
    }) as Record<string, unknown>;
    expect(parsed.role).toBeUndefined();
    expect(parsed.active).toBeUndefined();
    expect(parsed.id).toBeUndefined();
  });

  it("aplica las mismas reglas de usuario y correo que el alta", () => {
    expect(profileUpdateSchema.safeParse({ ...base, username: "ana torres" }).success).toBe(
      false,
    );
    expect(profileUpdateSchema.safeParse({ ...base, email: "no-es-correo" }).success).toBe(
      false,
    );
    expect(profileUpdateSchema.parse({ ...base, email: " Ana@Correo.COM " }).email).toBe(
      "ana@correo.com",
    );
  });

  it("exige que la contraseña nueva tenga 8 caracteres", () => {
    expect(
      profileUpdateSchema.safeParse({ ...base, newPassword: "1234567" }).success,
    ).toBe(false);
  });
});

describe("solicitudes de contraseña", () => {
  it("exige que la persona escriba algo con lo que buscarla", () => {
    expect(passwordResetRequestSchema.safeParse({ identifier: "" }).success).toBe(false);
    expect(passwordResetRequestSchema.safeParse({ identifier: "   " }).success).toBe(false);
  });

  it("acepta tanto un usuario como un correo, sin exigir formato", () => {
    // Quien lo escribe ya está teniendo problemas para entrar: filtrar por
    // formato solo le quitaría la única vía que le queda para pedir ayuda.
    expect(passwordResetRequestSchema.parse({ identifier: "ana" }).identifier).toBe("ana");
    expect(
      passwordResetRequestSchema.parse({ identifier: "ana@correo.com" }).identifier,
    ).toBe("ana@correo.com");
  });

  it("solo deja cerrar una solicitud como atendida o descartada", () => {
    expect(passwordResetResolveSchema.safeParse({ status: "RESOLVED" }).success).toBe(true);
    expect(passwordResetResolveSchema.safeParse({ status: "DISMISSED" }).success).toBe(true);
    expect(passwordResetResolveSchema.safeParse({ status: "PENDING" }).success).toBe(false);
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

describe("al editar, lo que no se manda no se toca", () => {
  // Las rutas guardan todo campo que no llegue como `undefined`. Si la validación
  // rellenara los ausentes, cambiar un nombre pondría el pago en 0 o quitaría al
  // líder. Con `toEqual` no basta: trata igual un campo ausente y uno `undefined`.
  it.each([
    ["integrante", memberUpdateSchema, { name: "Ana" }],
    ["evento", eventUpdateSchema, { name: "Retiro" }],
    ["grupo", groupUpdateSchema, { mission: "Cocina" }],
    ["usuario", userUpdateSchema, { name: "Ana" }],
  ])("%s", (_, schema, input) => {
    expect(schema.parse(input)).toStrictEqual(input);
    expect(schema.parse({})).toStrictEqual({});
  });

  it("vaciar un campo sí lo borra", () => {
    expect(eventUpdateSchema.parse({ date: null, feeAmount: "" })).toStrictEqual({
      date: null,
      feeAmount: null,
    });
    expect(groupUpdateSchema.parse({ leaderId: "" })).toStrictEqual({ leaderId: null });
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

  it("también en español cuando el esquema no trae un texto propio", () => {
    expect(() => parseBody(memberCreateSchema, { groupId: "g1" })).toThrow(/se esperaba/);
    expect(() =>
      parseBody(memberCreateSchema, { groupId: "g1", name: "a".repeat(121) }),
    ).toThrow(/120 caracteres/);
  });
});
