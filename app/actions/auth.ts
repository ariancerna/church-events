"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";

import { signIn, signOut } from "@/auth";
import { HttpError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import { passwordResetRequestSchema } from "@/lib/validation";

export type LoginState = { error: string | null };

/**
 * Freno a la fuerza bruta. El login es a la vez la puerta más valiosa y la más
 * cara de atender (bcrypt con 12 rondas), así que conviene cortar antes.
 *
 * Se cuentan dos cosas distintas a propósito:
 *
 *  - Por IP + usuario: aporrear una cuenta concreta se frena rápido, y no deja
 *    fuera al resto de la gente que comparte esa IP (en la iglesia todos salen
 *    por el mismo WiFi).
 *  - Por IP a secas, más holgado: evita que se esquive lo anterior probando un
 *    usuario distinto en cada intento.
 *
 * El contador va por lo que la persona escribió, no por la cuenta a la que
 * corresponde: quien conozca el usuario Y el correo de alguien tiene dos cubos
 * en vez de uno. Se acepta porque saber cuál es el cubo real exigiría consultar
 * la base ANTES de limitar, que es justo el trabajo que esto evita; y de todos
 * modos el límite por IP sigue cortando el intento en seco.
 */
function throttleLogin(ip: string, identifier: string) {
  enforceRateLimit(`login:${ip}:${identifier}`, {
    limit: 8,
    windowMs: 5 * 60_000,
    message: "Demasiados intentos con este usuario. Espera unos minutos.",
  });
  enforceRateLimit(`login:${ip}`, {
    limit: 40,
    windowMs: 5 * 60_000,
    message: "Demasiados intentos desde esta conexión. Espera unos minutos.",
  });
}

/** Evita "open redirects": solo aceptamos rutas internas. */
function safePath(value: FormDataEntryValue | null): string {
  const raw = typeof value === "string" ? value : "";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  // Un solo campo para las dos formas de entrar: el usuario o el correo. Quién
  // es quién lo decide `authorize` en auth.ts, mirando si hay una arroba.
  const identifier = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!identifier || !password) {
    return { error: "Escribe tu usuario o correo y tu contraseña." };
  }

  try {
    throttleLogin(clientIp(await headers()), identifier.toLowerCase());
  } catch (error) {
    if (error instanceof HttpError) return { error: error.message };
    throw error;
  }

  try {
    // Redirigimos a "/" y el middleware manda a cada quien a su panel según rol.
    await signIn("credentials", {
      identifier,
      password,
      redirectTo: safePath(formData.get("callbackUrl")),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Usuario, correo o contraseña incorrectos." };
    }
    // signIn lanza NEXT_REDIRECT cuando todo salió bien: hay que dejarlo pasar.
    throw error;
  }

  return { error: null };
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}

// --- "Olvidé mi contraseña" -------------------------------------------------

export type ResetRequestState = { error: string | null; done: boolean };

/**
 * Deja constancia de que alguien no puede entrar, para que el administrador se
 * lo resuelva desde el panel de Usuarios.
 *
 * No se manda ningún correo ni se genera ningún enlace mágico: montar y
 * mantener un servidor de correo para una iglesia donde el administrador está
 * a un mensaje de distancia añadía una pieza frágil a cambio de poco. Aquí la
 * "autenticación" del que pide es humana: el admin reconoce a la persona antes
 * de darle contraseña nueva.
 *
 * Pase lo que pase se responde lo mismo. Si dijéramos "ese usuario no existe",
 * el formulario se convertiría en una forma cómoda de averiguar qué cuentas hay
 * en la app, que es justo el dato con el que empieza un ataque de contraseñas.
 */
export async function requestPasswordResetAction(
  _prev: ResetRequestState,
  formData: FormData,
): Promise<ResetRequestState> {
  const parsed = passwordResetRequestSchema.safeParse({
    identifier: String(formData.get("identifier") ?? ""),
    note: String(formData.get("note") ?? ""),
  });
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { error: first?.message ?? "Revisa los datos.", done: false };
  }

  const identifier = parsed.data.identifier.toLowerCase();
  const note = parsed.data.note || null;

  try {
    const ip = clientIp(await headers());
    enforceRateLimit(`reset-request:${ip}:${identifier}`, {
      limit: 3,
      windowMs: 60 * 60_000,
      message: "Ya enviaste tu solicitud. El administrador la verá en un momento.",
    });
    enforceRateLimit(`reset-request:${ip}`, {
      limit: 10,
      windowMs: 60 * 60_000,
      message: "Demasiadas solicitudes desde esta conexión. Intenta más tarde.",
    });
  } catch (error) {
    if (error instanceof HttpError) return { error: error.message, done: false };
    throw error;
  }

  // Mismo criterio que al entrar: la arroba decide si es correo o usuario.
  const user = identifier.includes("@")
    ? await prisma.user.findUnique({
        where: { email: identifier },
        select: { id: true },
      })
    : await prisma.user.findUnique({
        where: { username: identifier },
        select: { id: true },
      });

  // Si ya hay una solicitud sin atender de la misma persona no se crea otra:
  // insistir es lo natural cuando uno no puede entrar, y el panel del admin se
  // llenaría de copias de la misma petición.
  const pending = await prisma.passwordResetRequest.findFirst({
    where: {
      status: "PENDING",
      ...(user ? { userId: user.id } : { userId: null, identifier }),
    },
    select: { id: true },
  });

  if (pending) {
    // La nota sí se actualiza: puede que en el segundo intento den un dato
    // mejor para identificarse.
    if (note) {
      await prisma.passwordResetRequest.update({
        where: { id: pending.id },
        data: { note },
      });
    }
  } else {
    await prisma.passwordResetRequest.create({
      data: { identifier, note, userId: user?.id ?? null },
    });
    await prunePasswordResetRequests();
  }

  return { error: null, done: true };
}

/** Cuánto se guarda una solicitud ya atendida antes de desaparecer. */
const RESET_REQUEST_RETENTION_DAYS = 90;

/**
 * Tira las solicitudes viejas ya resueltas o descartadas.
 *
 * Se hace aquí, al crear una nueva, y no con una tarea programada: es el único
 * momento en que esta tabla crece, la app no tiene dónde colgar un cron sin
 * añadir infraestructura, y una limpieza que solo corre cuando hay algo que
 * limpiar no se puede quedar dormida sin que nadie lo note.
 *
 * Las pendientes no se tocan nunca, tengan la edad que tengan: una solicitud
 * sin atender es trabajo por hacer, no basura.
 */
async function prunePasswordResetRequests() {
  const cutoff = new Date(
    Date.now() - RESET_REQUEST_RETENTION_DAYS * 24 * 60 * 60_000,
  );

  await prisma.passwordResetRequest.deleteMany({
    where: {
      status: { in: ["RESOLVED", "DISMISSED"] },
      resolvedAt: { lt: cutoff },
    },
  });
}
