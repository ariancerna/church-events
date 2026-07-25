import { CHURCH_FULL_NAME } from "@/lib/branding";

/**
 * Logo completo de la iglesia (corona + nombre + lema).
 *
 * El texto del logo es verde oscuro, así que sobre el tema oscuro no se leería.
 * Por eso en modo oscuro se pinta detrás una placa blanca; en modo claro no
 * hace falta y el logo va suelto sobre el fondo.
 */
export function ChurchLogo({
  className = "w-64",
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <div className="inline-block rounded-2xl p-2 dark:bg-white dark:p-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo-jfv.webp"
        alt={CHURCH_FULL_NAME}
        width={720}
        height={419}
        className={`h-auto ${className}`}
        fetchPriority={priority ? "high" : undefined}
      />
    </div>
  );
}

/**
 * Solo la corona. Al ser dorada se lee bien en las dos tonalidades, así que
 * se usa como marca pequeña en la cabecera y como favicon.
 */
export function CrownMark({ className = "h-8" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/corona-jfv.webp"
      alt=""
      aria-hidden="true"
      width={320}
      height={193}
      className={`w-auto object-contain ${className}`}
    />
  );
}
