import { CrownMark } from "@/components/logo";
import { ThemeButton } from "@/components/theme-toggle";
import { CHURCH_NAME, CHURCH_TAGLINE } from "@/lib/branding";

/**
 * Las pantallas de antes de entrar. En el celular la iglesia va arriba y el
 * formulario en la hoja; en la computadora, una mitad para cada cosa.
 *
 * El nombre va como texto y no con el logo completo porque sus letras son verdes
 * y sobre fondo oscuro casi no se leen. Es la misma composición que usa la web
 * de la iglesia.
 */
export function EntryShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <main className="frame flex min-h-dvh flex-col lg:flex-row">
      <div className="absolute right-4 top-4 z-10 lg:left-8 lg:right-auto lg:top-8">
        <ThemeButton />
      </div>

      <div className="flex flex-col items-center justify-center px-6 pb-10 pt-14 text-center lg:w-1/2 lg:items-start lg:px-16 lg:text-left xl:px-24">
        <span className="relative">
          <span className="ripples" aria-hidden="true" />
          <CrownMark className="h-20 sm:h-24 lg:h-32" priority />
        </span>
        <p className="mt-5 max-w-[11ch] text-balance font-display text-4xl font-extrabold leading-[0.98] tracking-[-0.04em] lg:text-6xl xl:text-7xl">
          {CHURCH_NAME}
        </p>
        <p className="on-frame mt-3 font-medium lg:text-lg">{CHURCH_TAGLINE}</p>
      </div>

      <div className="sheet grid lg:place-items-center lg:rounded-l-3xl lg:rounded-tr-none">
        <div className="mx-auto w-full max-w-sm px-5 pb-12 pt-8 lg:py-12">
          <h1 className="text-3xl font-extrabold">{title}</h1>
          <p className="mb-7 mt-1.5 text-muted">{description}</p>
          {children}
        </div>
      </div>
    </main>
  );
}
