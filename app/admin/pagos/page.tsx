import Link from "next/link";
import { ArrowRight, ScrollText } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/ui";
import {
  PAYMENT_LOG_PAGE_SIZE,
  getPaymentLog,
  getPaymentLogEvents,
} from "@/lib/data";
import { PAYMENT_LABEL, formatCurrency } from "@/lib/format";
import { requirePagePaymentLogViewer } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";
import type { PaymentLogEntry } from "@/lib/types";

type Props = {
  searchParams: Promise<{ evento?: string; pagina?: string }>;
};

/**
 * Registro de movimientos de dinero. Solo el administrador llega aquí: el
 * guard de la página lo comprueba aparte del middleware.
 */
export default async function PaymentLogPage({ searchParams }: Props) {
  await requirePagePaymentLogViewer();

  const { evento, pagina } = await searchParams;
  const page = Number(pagina) > 0 ? Number(pagina) : 1;
  const eventId = evento && evento !== "todos" ? evento : undefined;

  const [{ entries, total }, events] = await Promise.all([
    getPaymentLog({ eventId, page }),
    getPaymentLogEvents(),
  ]);

  const lastPage = Math.max(1, Math.ceil(total / PAYMENT_LOG_PAGE_SIZE));
  const linkTo = (p: number) =>
    `/admin/pagos?${new URLSearchParams({
      ...(eventId ? { evento: eventId } : {}),
      ...(p > 1 ? { pagina: String(p) } : {}),
    })}`;

  return (
    <>
      <PageHeader
        title="Registro de pagos"
        subtitle="Cada cambio de monto o de estado queda aquí, con quién lo hizo y cuándo. Nadie puede editarlo ni borrarlo."
      />

      {events.length > 0 ? (
        <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filtrar por evento">
          <FilterChip href="/admin/pagos" label="Todos" active={!eventId} />
          {events.map((e) => (
            <FilterChip
              key={e.id}
              href={`/admin/pagos?evento=${e.id}`}
              label={e.name}
              active={eventId === e.id}
            />
          ))}
        </nav>
      ) : null}

      {entries.length === 0 ? (
        <EmptyState
          title="Todavía no hay movimientos"
          description="En cuanto alguien registre o modifique un pago, la línea aparecerá aquí."
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">
            {total} movimiento{total === 1 ? "" : "s"} · página {page} de {lastPage}
          </p>

          <ul className="space-y-3">
            {entries.map((entry) => (
              <li key={entry.id} className="card p-4">
                <LogEntry entry={entry} />
              </li>
            ))}
          </ul>

          {lastPage > 1 ? (
            <nav
              className="mt-6 flex items-center justify-between gap-3"
              aria-label="Paginación"
            >
              {page > 1 ? (
                <Link href={linkTo(page - 1)} className="btn-secondary btn-sm">
                  ← Más recientes
                </Link>
              ) : (
                <span />
              )}
              {page < lastPage ? (
                <Link href={linkTo(page + 1)} className="btn-secondary btn-sm">
                  Más antiguos →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </>
      )}

      <div className="card mt-6 flex gap-3 p-4 text-sm text-muted">
        <ScrollText className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="mb-1 font-semibold text-fg">Para qué sirve</p>
          <p>
            Si algún día no cuadra lo recaudado, aquí se ve exactamente quién
            cambió el monto de cada persona y en qué momento. Las líneas se
            conservan aunque después se elimine al integrante, al grupo o al
            usuario que hizo el cambio.
          </p>
        </div>
      </div>
    </>
  );
}

function FilterChip({
  href,
  label,
  active,
}: {
  href: string;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={`chip ring-1 transition ${
        active
          ? "bg-brand/10 text-brand ring-brand/30"
          : "bg-surface-2 text-muted ring-line hover:text-fg"
      }`}
    >
      {label}
    </Link>
  );
}

function LogEntry({ entry }: { entry: PaymentLogEntry }) {
  const when = new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(entry.createdAt));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{entry.memberName}</p>
          <p className="text-sm text-muted">
            {entry.groupName} · {entry.eventName}
          </p>
        </div>
        {entry.action === "DELETE" ? (
          <span className="chip bg-rose-500/12 text-rose-700 ring-rose-500/30 dark:text-rose-300">
            integrante eliminado
          </span>
        ) : (
          <span className="chip bg-surface-2 text-muted ring-line">
            cambio de pago
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Amount value={entry.previousAmount} status={entry.previousStatus} />
        <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        {entry.action === "DELETE" ? (
          <span className="font-medium text-rose-600 dark:text-rose-400">
            eliminado
          </span>
        ) : (
          <Amount value={entry.newAmount} status={entry.newStatus} emphasis />
        )}
      </div>

      <p className="text-sm text-muted">
        {entry.actorName}{" "}
        <span className="font-mono text-xs">({entry.actorUsername})</span> ·{" "}
        {ROLE_LABEL[entry.actorRole]} · {when}
      </p>
    </div>
  );
}

function Amount({
  value,
  status,
  emphasis = false,
}: {
  value: number | null;
  status: PaymentLogEntry["previousStatus"];
  emphasis?: boolean;
}) {
  return (
    <span className={emphasis ? "font-semibold" : "text-muted"}>
      <span className="tabular-nums">{formatCurrency(value)}</span>
      {status ? (
        <span className="ml-1 text-xs">({PAYMENT_LABEL[status]})</span>
      ) : null}
    </span>
  );
}
