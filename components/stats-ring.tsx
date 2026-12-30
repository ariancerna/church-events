import { Ring } from "@/components/ring";
import { formatCurrency, percent } from "@/lib/format";
import type { Stats } from "@/lib/types";

/**
 * Cómo va un grupo o un evento, en dos anillos: por fuera el dinero y, cuando
 * empieza a llegar gente, por dentro la llegada. Si el evento no tiene costo, el
 * de fuera cuenta cuántos pagaron.
 */
export function StatsRing({
  stats,
  onFrame = false,
  showCaption = false,
  className,
}: {
  stats: Stats;
  onFrame?: boolean;
  showCaption?: boolean;
  className?: string;
}) {
  const { totalMembers, paid, checkedIn, collected, expected } = stats;
  const money = expected
    ? { value: percent(collected, expected), caption: "recaudado" }
    : { value: percent(paid, totalMembers), caption: "pagó" };

  const label = [
    expected
      ? `${money.value}% recaudado: ${formatCurrency(collected)} de ${formatCurrency(expected)}`
      : `Pagaron ${paid} de ${totalMembers}`,
    checkedIn > 0 ? `Llegaron ${checkedIn} de ${totalMembers}` : null,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <Ring
      label={label}
      onFrame={onFrame}
      className={className}
      arcs={[
        { value: money.value, className: onFrame ? "stroke-[#9cc4ef]" : "stroke-accent" },
        ...(checkedIn > 0
          ? [
              {
                value: percent(checkedIn, totalMembers),
                className: onFrame ? "stroke-emerald-400" : "stroke-emerald-500",
              },
            ]
          : []),
      ]}
    >
      <span className="block font-display text-[1.375em] font-extrabold tracking-tight">
        {money.value}%
      </span>
      {/* En pequeño no se leería, y al lado ya va la cifra con su nombre. */}
      {showCaption ? (
        <span
          className={`mt-[0.2em] hidden text-[0.625em] font-semibold sm:block ${
            onFrame ? "on-frame" : "text-muted"
          }`}
        >
          {money.caption}
        </span>
      ) : null}
    </Ring>
  );
}

/** El de las portadas, con su tamaño para celular y para pantallas anchas. */
export function HeroRing({ stats }: { stats: Stats }) {
  return (
    <StatsRing
      stats={stats}
      onFrame
      showCaption
      className="h-[5.25rem] w-[5.25rem] text-[15px] sm:h-40 sm:w-40 sm:text-[1.625rem]"
    />
  );
}
