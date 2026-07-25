"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";

export type LoginState = { error: string | null };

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
