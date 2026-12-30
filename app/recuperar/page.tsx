import type { Metadata } from "next";

import { EntryShell } from "@/components/entry-shell";
import { PasswordResetRequestForm } from "@/components/password-reset-request-form";
import { CHURCH_NAME } from "@/lib/branding";

export const metadata: Metadata = {
  title: `Recuperar contraseña · ${CHURCH_NAME}`,
  // Página pública sin nada que indexar, y además revela los nombres de los
  // campos de acceso: mejor fuera de los buscadores.
  robots: { index: false, follow: false },
};

export default function RecoverPage() {
  return (
    <EntryShell
      title="Recuperar contraseña"
      description="Avísale al administrador y te pondrá una nueva."
    >
      <PasswordResetRequestForm />
      <p className="mt-8 text-sm text-muted">
        Por seguridad la contraseña no se puede ver ni recuperar: solo se cambia por
        una nueva.
      </p>
    </EntryShell>
  );
}
