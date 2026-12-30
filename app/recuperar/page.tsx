import type { Metadata } from "next";

import { ChurchBanner } from "@/components/logo";
import { PasswordResetRequestForm } from "@/components/password-reset-request-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { CHURCH_NAME } from "@/lib/branding";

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

        <div className="card overflow-hidden shadow-sm">
          <ChurchBanner />
          <div className="p-6 sm:p-8">
            <h1 className="text-xl font-bold">Recuperar contraseña</h1>
            <p className="mb-6 mt-1 text-sm text-muted">
              Avísale al administrador y te asignará una nueva
            </p>
            <PasswordResetRequestForm />
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-muted">
          Por seguridad la contraseña no se puede ver ni recuperar: solo se
          cambia por una nueva.
        </p>
      </div>
    </main>
  );
}
