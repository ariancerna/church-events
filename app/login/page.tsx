import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";
import { ChurchLogo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { APP_NAME, CHURCH_NAME } from "@/lib/branding";

export const metadata: Metadata = { title: `Entrar · ${CHURCH_NAME}` };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <ThemeToggle />
        </div>

        <div className="card p-6 shadow-sm sm:p-8">
          <div className="mb-6 text-center">
            {/* El logo ya trae el nombre; el h1 va oculto para lectores de pantalla. */}
            <h1 className="sr-only">
              {CHURCH_NAME} · {APP_NAME}
            </h1>
            <ChurchLogo className="mx-auto w-56" priority />
            <p className="mt-4 text-sm font-bold uppercase tracking-wider text-brand">
              {APP_NAME}
            </p>
            <p className="mt-1 text-sm text-muted">
              Entra con el usuario que te dieron
            </p>
          </div>

          <LoginForm callbackUrl={callbackUrl ?? "/"} />
        </div>

        <p className="mt-6 text-center text-xs text-muted">
          ¿Olvidaste tu contraseña? Pídele al administrador que te la cambie.
        </p>
      </div>
    </main>
  );
}
