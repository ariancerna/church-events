import { CrownMark } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { CHURCH_NAME, CHURCH_TAGLINE } from "@/lib/branding";

/**
 * Marco de las páginas públicas (información del evento, galería y votación).
 * No lleva navegación ni sesión: quien entra solo tiene el link.
 */
export function PublicShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <CrownMark className="h-8 shrink-0" />
            <span className="hidden flex-col leading-tight sm:flex">
              <span className="text-sm font-bold">{CHURCH_NAME}</span>
              <span className="text-[11px] text-muted">{CHURCH_TAGLINE}</span>
            </span>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main>
        <div className="brand-gradient">
          <div className="mx-auto max-w-3xl px-4 pb-14 pt-8 sm:pb-16 sm:pt-10">
            {/* En celular la cabecera solo tiene sitio para la corona. */}
            <p className="mb-4 inline-block rounded-full border border-white/25 px-3 py-1 text-xs font-semibold sm:hidden">
              {CHURCH_NAME}
            </p>
            <h1 className="page-title text-balance">{title}</h1>
            {subtitle ? <p className="mt-1.5 font-medium">{subtitle}</p> : null}
          </div>
        </div>
        <div className="relative -mt-6 rounded-t-3xl bg-bg">
          <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-8">{children}</div>
        </div>
      </main>

      <footer className="mx-auto max-w-3xl px-4 pb-10 pt-4 text-center text-xs text-muted">
        Iglesia Cristiana {CHURCH_NAME} · {CHURCH_TAGLINE}
      </footer>
    </div>
  );
}
