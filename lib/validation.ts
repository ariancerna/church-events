import { z } from "zod";
import { es } from "zod/locales";

import { HttpError } from "@/lib/http";

// Los errores que aquí no llevan texto propio salen de Zod, y por defecto en inglés.
z.config(es());

/** Texto opcional: "" y espacios en blanco se guardan como null. */
const optionalText = (max: number) =>
  z
    .string()
    .max(max, `Máximo ${max} caracteres.`)
    .transform((v) => {
      const t = v.trim();
      return t === "" ? null : t;
    })
    .nullable()
    .optional();

/** Acepta number o string ("1500", "1500.50", ""). */
const money = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((v) => {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : Number(v.replace(",", "."));
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  })
  .refine((n) => n === null || (!Number.isNaN(n) && n >= 0 && n <= 9_999_999), {
    message: "Monto inválido.",
  });

const requiredMoney = money.transform((n) => n ?? 0);

const isoDate = z
  .string()
  .nullable()
  .optional()
  .transform((v) => {
    if (!v) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  });

// --- Eventos ----------------------------------------------------------------

export const eventCreateSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del evento.").max(120),
  description: optionalText(1000),
  // Tipo libre: campamento, retiro, grupo pequeño, colecta…
  eventType: optionalText(60),
  date: isoDate,
  feeAmount: money,
});

export const eventUpdateSchema = eventCreateSchema.partial().extend({
  isArchived: z.boolean().optional(),
});

/** Lista de "qué llevar": se limpian los renglones vacíos y los duplicados. */
export const packingListSchema = z.object({
  packingList: z
    .array(z.string().max(150))
    .max(60, "Máximo 60 cosas en la lista.")
    .transform((items) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const raw of items) {
        const item = raw.trim().replace(/\s+/g, " ");
        if (!item) continue;
        const key = item.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(item);
      }
      return out;
    }),
});

// --- Encuestas --------------------------------------------------------------

export const pollCreateSchema = z.object({
  eventId: z.string().min(1),
  question: z
    .string()
    .trim()
    .min(5, "Escribe la pregunta de la encuesta.")
    .max(200),
  isActive: z.boolean().optional(),
});

export const pollUpdateSchema = z.object({
  question: z.string().trim().min(5).max(200).optional(),
  isActive: z.boolean().optional(),
});

export const voteSchema = z.object({
  groupId: z.string().min(1, "Elige un grupo."),
  voterName: optionalText(80),
  voterToken: z.string().trim().min(10).max(120),
});

/**
 * Votos que el admin o el pastor registra a mano desde el panel (gente que
 * vota a mano alzada o sin móvil). `delta` positivo suma y negativo quita;
 * quitar solo afecta a los votos manuales, nunca a los del público.
 */
export const manualVoteSchema = z.object({
  groupId: z.string().min(1, "Elige un grupo."),
  delta: z
    .number()
    .int("Los votos se cuentan de uno en uno.")
    .min(-50, "Como máximo 50 votos de una vez.")
    .max(50, "Como máximo 50 votos de una vez.")
    .refine((n) => n !== 0, "Indica cuántos votos sumar o quitar."),
});

// --- Check-in ---------------------------------------------------------------

export const checkInSchema = z.object({
  // Se puede marcar por QR (qrToken) o tocando el nombre (memberId).
  qrToken: z.string().trim().min(6).max(200).optional(),
  memberId: z.string().trim().min(1).max(60).optional(),
  checkedIn: z.boolean(),
});

// --- Fotos ------------------------------------------------------------------

export const uploaderNameSchema = optionalText(80);

// --- Grupos -----------------------------------------------------------------

export const groupCreateSchema = z.object({
  eventId: z.string().min(1),
  name: z.string().trim().min(2, "Escribe el nombre del grupo.").max(120),
  mission: optionalText(500),
  leaderId: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : (v ?? null))),
});

export const groupUpdateSchema = groupCreateSchema.omit({ eventId: true }).partial();

// --- Integrantes ------------------------------------------------------------

export const memberCreateSchema = z.object({
  groupId: z.string().min(1),
  name: z.string().trim().min(2, "Escribe el nombre del integrante.").max(120),
  phone: optionalText(40),
  emergencyContactName: optionalText(120),
  emergencyContactPhone: optionalText(40),
  // El servidor avisa si ya hay alguien con ese nombre en el evento y corta la
  // inscripción con un 409. Quien inscribe confirma y se reintenta con
  // `force: true`, que salta esa comprobación. Ver `lib/duplicates.ts`.
  force: z.boolean().optional(),
});

export const memberUpdateSchema = z.object({
  name: z.string().trim().min(1, "El nombre no puede quedar vacío.").max(120).optional(),
  phone: optionalText(40),
  emergencyContactName: optionalText(120),
  emergencyContactPhone: optionalText(40),
  paymentStatus: z.enum(["PAID", "PARTIAL", "UNPAID"]).optional(),
  amountPaid: requiredMoney.optional(),
  notes: optionalText(1000),
});

// --- Usuarios ---------------------------------------------------------------

const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "El usuario debe tener al menos 3 caracteres.")
  .max(40)
  .regex(
    /^[a-z0-9._-]+$/,
    "Solo letras sin tilde, números, punto, guion y guion bajo.",
  );

const password = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres.")
  .max(200);

/**
 * Correo opcional del usuario.
 *
 * Se pasa a minúsculas porque también sirve para entrar: si se guardara tal
 * cual, quien lo escribiera distinto al iniciar sesión no se encontraría a sí
 * mismo. Y el vacío se guarda como null, no como "", porque la columna es
 * única y dos cuentas sin correo chocarían entre ellas.
 */
const optionalEmail = z
  .string()
  .max(160, "Máximo 160 caracteres.")
  .transform((v) => v.trim().toLowerCase())
  .refine((v) => v === "" || z.email().safeParse(v).success, {
    message: "Escribe un correo válido, por ejemplo maria@gmail.com.",
  })
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const userCreateSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre de la persona.").max(120),
  username,
  email: optionalEmail,
  password,
  role: z.enum(["ADMIN", "PASTOR", "LEADER"]),
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  username: username.optional(),
  // Vacío = quitarle el correo (a diferencia de la contraseña, ver abajo).
  email: optionalEmail,
  // Vacío = no cambiar la contraseña.
  password: z.union([password, z.literal("")]).optional(),
  role: z.enum(["ADMIN", "PASTOR", "LEADER"]).optional(),
  active: z.boolean().optional(),
});

/**
 * Lo que cada quien puede cambiarse a sí mismo desde "Mi perfil".
 *
 * Fíjate en lo que NO está: `role` ni `active`. No es un olvido — es el punto
 * entero de que este esquema exista aparte de `userUpdateSchema`. Si aquí
 * cupiera el rol, cualquier líder podría ascenderse a administrador con una
 * llamada hecha a mano, y la separación de permisos de toda la app se caería
 * por esa rendija. Esas dos cosas solo las toca quien gestiona usuarios.
 */
export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre.").max(120),
  username,
  email: optionalEmail,
  // Vacío = no cambiar la contraseña, igual que en el formulario del admin.
  newPassword: z.union([password, z.literal("")]).optional(),
  // Solo hace falta si se está cambiando la contraseña; la ruta lo exige.
  currentPassword: z.string().max(200).optional(),
});

// --- Solicitudes de "olvidé mi contraseña" ----------------------------------

export const passwordResetRequestSchema = z.object({
  // A propósito no se valida que exista ni que tenga forma de usuario o de
  // correo: es texto que escribe alguien que ya está teniendo problemas para
  // entrar, y el admin sabrá interpretarlo mejor que una expresión regular.
  identifier: z
    .string()
    .trim()
    .min(1, "Escribe tu usuario o tu correo.")
    .max(160, "Máximo 160 caracteres."),
  note: z.string().trim().max(300, "Máximo 300 caracteres.").optional(),
});

export const passwordResetResolveSchema = z.object({
  status: z.enum(["RESOLVED", "DISMISSED"]),
});

/** Parsea el body JSON de una petición y lanza HttpError 400 si no valida. */
export function parseBody<T extends z.ZodType>(
  schema: T,
  body: unknown,
): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new HttpError(400, first?.message ?? "Datos inválidos.");
  }
  return result.data;
}

/** Lee el JSON del request sin reventar si viene vacío o mal formado. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "El cuerpo de la petición no es JSON válido.");
  }
}
