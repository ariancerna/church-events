"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";

import { signIn, signOut } from "@/auth";
import { HttpError } from "@/lib/http";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";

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
 */
function throttleLogin(ip: string, username: string) {
  enforceRateLimit(`login:${ip}:${username}`, {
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
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!username || !password) {
    return { error: "Escribe tu usuario y tu contraseña." };
  }

  try {
    throttleLogin(clientIp(await headers()), username.toLowerCase());
  } catch (error) {
    if (error instanceof HttpError) return { error: error.message };
    throw error;
  }

  try {
    // Redirigimos a "/" y el middleware manda a cada quien a su panel según rol.
    await signIn("credentials", {
      username,
      password,
      redirectTo: safePath(formData.get("callbackUrl")),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Usuario o contraseña incorrectos." };
    }
    // signIn lanza NEXT_REDIRECT cuando todo salió bien: hay que dejarlo pasar.
    throw error;
  }

  return { error: null };
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}
