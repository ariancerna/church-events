import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";
import { ChurchBanner } from "@/components/logo";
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

        <div className="card overflow-hidden shadow-sm">
          <ChurchBanner />
          <div className="p-6 sm:p-8">
            <h1 className="text-xl font-bold">{APP_NAME}</h1>
            <p className="mb-6 mt-1 text-sm text-muted">
              Entra con el usuario o el correo que te dieron
            </p>
            <LoginForm callbackUrl={callbackUrl ?? "/"} />
          </div>
        </div>
      </div>
    </main>
  );
}
