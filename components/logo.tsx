import { CHURCH_NAME, CHURCH_TAGLINE } from "@/lib/branding";

/**
 * La corona con el nombre y el lema, sobre el degradado azul. Es la portada de
 * las pantallas de entrada.
 *
 * El nombre va como texto y no con el logo completo porque sus letras son verdes
 * y sobre fondo oscuro casi no se leen. Es la misma composición que usa la web
 * de la iglesia.
 */
export function ChurchBanner() {
  return (
    <div className="brand-gradient px-6 py-8 text-center">
      <CrownMark className="mx-auto h-20" priority />
      <p className="mt-4 text-balance font-display text-2xl font-bold leading-tight tracking-tight">
        {CHURCH_NAME}
      </p>
      <p className="mt-1 text-sm font-medium">{CHURCH_TAGLINE}</p>
    </div>
  );
}

/** Solo la corona: marca pequeña en las cabeceras. */
export function CrownMark({
  className = "h-8",
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/corona-jfv.webp"
      alt=""
      aria-hidden="true"
      width={320}
      height={193}
      className={`w-auto object-contain ${className}`}
      fetchPriority={priority ? "high" : undefined}
    />
  );
}
