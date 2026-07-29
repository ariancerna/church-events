import type { Metadata } from "next";

import { ChurchLogo } from "@/components/logo";
import { PasswordResetRequestForm } from "@/components/password-reset-request-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { APP_NAME, CHURCH_NAME } from "@/lib/branding";

export const metadata: Metadata = {
  title: `Recuperar contraseña · ${CHURCH_NAME}`,
  // Página pública sin nada que indexar, y además revela los nombres de los
  // campos de acceso: mejor fuera de los buscadores.
  robots: { index: false, follow: false },
};

export default function RecoverPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <ThemeToggle />
        </div>

        <div className="card p-6 shadow-sm sm:p-8">
          <div className="mb-6 text-center">
            <h1 className="sr-only">
              {CHURCH_NAME} · {APP_NAME} · Recuperar contraseña
            </h1>
            <ChurchLogo className="mx-auto w-56" priority />
            <p className="mt-4 text-sm font-bold uppercase tracking-wider text-brand">
              Recuperar contraseña
            </p>
            <p className="mt-1 text-sm text-muted">
              Avísale al administrador y te asignará una nueva
            </p>
          </div>

          <PasswordResetRequestForm />
        </div>

        <p className="mt-6 text-center text-xs text-muted">
          Por seguridad la contraseña no se puede ver ni recuperar: solo se
          cambia por una nueva.
        </p>
      </div>
    </main>
  );
}
