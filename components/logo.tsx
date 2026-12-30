/** Solo la corona: la marca de la iglesia en las cabeceras y las portadas. */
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
