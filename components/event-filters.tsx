import Link from "next/link";

type Filters = { tipo: string | null; archivados: boolean };

/** Etiquetas para ver un solo tipo de evento o incluir los archivados. */
export function EventFilters({
  basePath,
  types,
  current,
}: {
  basePath: string;
  types: string[];
  current: Filters;
}) {
  const href = ({ tipo, archivados }: Filters) => {
    const query = new URLSearchParams();
    if (tipo) query.set("tipo", tipo);
    if (archivados) query.set("archivados", "1");
    return query.size ? `${basePath}?${query}` : basePath;
  };

  return (
    <nav
      aria-label="Filtrar eventos"
      className="no-scrollbar -mx-4 mb-7 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {types.length > 0
        ? [null, ...types].map((tipo) => (
            <Pill
              key={tipo ?? "todos"}
              href={href({ ...current, tipo })}
              active={current.tipo === tipo}
            >
              {tipo ?? "Todos"}
            </Pill>
          ))
        : null}
      <Pill
        href={href({ ...current, archivados: !current.archivados })}
        active={current.archivados}
      >
        Con archivados
      </Pill>
    </nav>
  );
}

/** Un filtro que es un enlace: funciona antes de que cargue el JavaScript. */
export function Pill({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={`pill ${active ? "pill-active" : ""}`}
    >
      {children}
    </Link>
  );
}
