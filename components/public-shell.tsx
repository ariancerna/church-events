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
            <span className="flex flex-col leading-tight">
              <span className="text-sm font-bold">{CHURCH_NAME}</span>
              <span className="text-[11px] text-muted">{CHURCH_TAGLINE}</span>
            </span>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="page-title text-balance">{title}</h1>
        {subtitle ? <p className="mt-1 text-muted">{subtitle}</p> : null}
        <div className="mt-6">{children}</div>
      </main>

      <footer className="mx-auto max-w-3xl px-4 pb-10 pt-4 text-center text-xs text-muted">
        Iglesia Cristiana {CHURCH_NAME} · {CHURCH_TAGLINE}
      </footer>
    </div>
  );
}
