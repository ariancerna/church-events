import { CrownMark } from "@/components/logo";
import { ThemeButton } from "@/components/theme-toggle";
import { CHURCH_NAME, CHURCH_TAGLINE } from "@/lib/branding";

/**
 * Marco de las páginas públicas (información del evento, galería y votación).
 * No lleva navegación ni sesión: quien entra solo tiene el link.
 *
 * La portada es un afiche: es lo primero que alguien ve de la iglesia al abrir
 * el enlace que le llegó por WhatsApp.
 */
export function PublicShell({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string;
  subtitle?: string | null;
  /** Una frase corta destacada: "Faltan 12 días". */
  badge?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="frame flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 pt-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="relative shrink-0">
            <span className="ripples" aria-hidden="true" />
            <CrownMark className="h-9" priority />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-display text-[17px] font-bold tracking-tight">
              {CHURCH_NAME}
            </span>
            <span className="on-frame block truncate text-xs">{CHURCH_TAGLINE}</span>
          </span>
        </div>
        <ThemeButton />
      </header>

      <main className="flex flex-1 flex-col">
        <div className="mx-auto w-full max-w-2xl px-4 pb-12 pt-14 sm:px-6 sm:pb-16 sm:pt-20">
          {badge ? (
            <p className="mb-4 inline-flex min-h-8 items-center rounded-full bg-white px-3.5 text-sm font-bold text-[#141a29]">
              {badge}
            </p>
          ) : null}
          <h1 className="text-balance break-words font-display text-[2.75rem] font-extrabold leading-[0.98] tracking-[-0.04em] sm:text-7xl">
            {title}
          </h1>
          {subtitle ? <p className="on-frame mt-4 text-lg font-medium">{subtitle}</p> : null}
        </div>

        <div className="sheet flex flex-col">
          <div className="mx-auto w-full max-w-2xl flex-1 px-4 pb-10 pt-7 sm:px-6 sm:pt-9">
            {children}
          </div>
          <footer className="mx-auto max-w-2xl px-4 pb-10 text-center text-xs text-muted">
            Iglesia Cristiana {CHURCH_NAME} · {CHURCH_TAGLINE}
          </footer>
        </div>
      </main>
    </div>
  );
}
