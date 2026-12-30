import type { Metadata } from "next";

import { EntryShell } from "@/components/entry-shell";
import { LoginForm } from "@/components/login-form";
import { APP_NAME, CHURCH_NAME } from "@/lib/branding";

export const metadata: Metadata = { title: `Entrar · ${CHURCH_NAME}` };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; sesion?: string }>;
}) {
  const { callbackUrl, sesion } = await searchParams;

  return (
    <EntryShell
      title={APP_NAME}
      description="Entra con el usuario o el correo que te dieron."
    >
      {sesion === "cerrada" ? (
        <p
          role="status"
          className="mb-5 rounded-xl bg-amber-500/12 px-3.5 py-3 text-sm font-medium text-warn"
        >
          Tu sesión se cerró porque tu cuenta cambió. Vuelve a entrar.
        </p>
      ) : null}
      <LoginForm callbackUrl={callbackUrl ?? "/"} />
    </EntryShell>
  );
}
