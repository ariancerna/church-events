import Link from "next/link";

import { EventDialog } from "@/components/event-dialog";
import { EventFilters } from "@/components/event-filters";
import { EmptyState, PageHeader, PaymentBar } from "@/components/ui";
import { getEventSummaries, getEventTypes } from "@/lib/data";
import { formatCurrency, formatDate } from "@/lib/format";
import { sumStats } from "@/lib/stats";
import type { EventSummary } from "@/lib/types";

/** Listado de eventos. La comparten el admin y el pastor. */
export async function EventsView({
  basePath,
  canManage,
  filters,
}: {
  basePath: string;
  canManage: boolean;
  filters: { tipo?: string; archivados?: string };
}) {
  const includeArchived = filters.archivados === "1";
  const eventType = filters.tipo || null;

  const [events, types] = await Promise.all([
    getEventSummaries({ includeArchived, eventType }),
    getEventTypes(),
  ]);
  const total = sumStats(events.map((e) => e.stats));
  const filtering = Boolean(eventType) || includeArchived;

  return (
    <>
      <PageHeader
        title="Eventos"
        subtitle={
          canManage
            ? "Campamentos, retiros, grupos pequeños, colectas… crea el evento, sus grupos y asigna un líder a cada uno."
            : "Resumen de todos los eventos de la iglesia."
        }
        action={canManage ? <EventDialog label="Nuevo evento" /> : undefined}
      />

      {(types.length > 0 || events.length > 0) && (
        <div className="mb-6">
          <EventFilters types={types} />
        </div>
      )}

      {events.length === 0 ? (
        <EmptyState
          title={filtering ? "Ningún evento coincide" : "Todavía no hay eventos"}
          description={
            filtering
              ? "Prueba quitando el filtro de tipo o marcando la casilla de archivados."
              : canManage
                ? "Empieza creando el primero, por ejemplo “Campamento Boy Scout”."
                : "Cuando el administrador cree un evento, aparecerá aquí."
          }
          action={
            canManage && !filtering ? (
              <EventDialog label="Crear el primer evento" />
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SmallStat label="Eventos" value={events.length} />
            <SmallStat label="Inscritos en total" value={total.totalMembers} />
            <SmallStat
              label="Recaudado en total"
              value={formatCurrency(total.collected)}
            />
          </div>

          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {events.map((event) => (
              <li key={event.id}>
                <EventCard event={event} href={`${basePath}/eventos/${event.id}`} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function SmallStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

function EventCard({ event, href }: { event: EventSummary; href: string }) {
  return (
    <Link
      href={href}
      className="card block h-full p-5 transition hover:border-accent/50 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{event.name}</h2>
          <p className="text-sm text-muted">{formatDate(event.date)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {event.feeAmount != null ? (
            <span className="chip bg-accent/12 text-brand ring-accent/30">
              {formatCurrency(event.feeAmount)} c/u
            </span>
          ) : null}
          {event.isArchived ? (
            <span className="chip bg-surface-2 text-muted ring-line">archivado</span>
          ) : null}
        </div>
      </div>

      {event.eventType ? (
        <span className="mt-2 inline-block rounded-md bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">
          {event.eventType}
        </span>
      ) : null}

      {event.description ? (
        <p className="mt-2 line-clamp-2 text-sm text-muted">{event.description}</p>
      ) : null}

      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className="text-xs text-muted">Grupos</dt>
          <dd className="text-lg font-bold tabular-nums">{event.groupCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Inscritos</dt>
          <dd className="text-lg font-bold tabular-nums">{event.stats.totalMembers}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Recaudado</dt>
          <dd className="text-lg font-bold tabular-nums">
            {formatCurrency(event.stats.collected)}
          </dd>
        </div>
      </dl>

      <div className="mt-3">
        <PaymentBar stats={event.stats} />
      </div>
    </Link>
  );
}
