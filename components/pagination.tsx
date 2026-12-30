import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

/** Los botones de abajo de las bitácoras, que van de lo reciente a lo antiguo. */
export function Pagination({
  page,
  lastPage,
  hrefOf,
}: {
  page: number;
  lastPage: number;
  hrefOf: (page: number) => string;
}) {
  if (lastPage <= 1) return null;
  return (
    <nav
      className="mt-6 flex flex-wrap items-center justify-between gap-3"
      aria-label="Paginación"
    >
      {page > 1 ? (
        <Link href={hrefOf(page - 1)} className="btn-secondary btn-sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Más recientes
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-muted">
        {page} de {lastPage}
      </span>
      {page < lastPage ? (
        <Link href={hrefOf(page + 1)} className="btn-secondary btn-sm">
          Más antiguos
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
