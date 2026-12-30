type Arc = {
  /** De 0 a 100. */
  value: number;
  /** El color, como clase de trazo: `stroke-accent`. */
  className: string;
};

/**
 * Anillos concéntricos: uno por medida, de fuera hacia dentro. Repiten las
 * ondas de la portada, y se leen de un vistazo desde lejos.
 *
 * Son un dibujo: `label` tiene que decir con palabras lo mismo que enseñan.
 */
export function Ring({
  arcs,
  label,
  className = "h-24 w-24",
  onFrame = false,
  children,
}: {
  arcs: Arc[];
  label: string;
  className?: string;
  onFrame?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={`relative grid shrink-0 place-items-center ${className}`}
    >
      <svg
        viewBox="0 0 44 44"
        className="absolute inset-0 h-full w-full -rotate-90 fill-none"
        aria-hidden="true"
      >
        {arcs.map(({ value, className: color }, i) => {
          const radius = 20 - i * 4.5;
          const shown = Math.max(0, Math.min(value, 100));
          return (
            <g key={i} strokeWidth={3}>
              <circle
                cx={22}
                cy={22}
                r={radius}
                className={onFrame ? "stroke-white/15" : "stroke-line"}
              />
              {shown > 0 ? (
                <circle
                  cx={22}
                  cy={22}
                  r={radius}
                  pathLength={100}
                  strokeDasharray={`${shown} 100`}
                  strokeLinecap="round"
                  className={`ring-value ${color}`}
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      <span className="relative text-center leading-none">{children}</span>
    </div>
  );
}
