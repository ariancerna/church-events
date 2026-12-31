import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";

import { DateTile } from "@/components/date-tile";
import { EventDialog } from "@/components/event-dialog";
import { EventFilters } from "@/components/event-filters";
import { Figures, Page, SectionHeader } from "@/components/page";
import { EmptyState, ProgressBar } from "@/components/ui";
import { getEventSummaries, getEventTypes } from "@/lib/data";
import { countdown, formatEventDate, splitEvents } from "@/lib/event-date";
import { formatCurrency } from "@/lib/format";
import { sumStats } from "@/lib/stats";
import type { EventSummary } from "@/lib/types";

/** Listado de eventos. Lo comparten el admin y el pastor. */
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
  const { next, upcoming, past } = splitEvents(events);
  const others = upcoming.length + past.length > 0;
  const split = next !== null && others;
  const hrefOf = (event: EventSummary) => `${basePath}/eventos/${event.id}`;

  return (
    <Page
      title="Eventos"
      meta={
        events.length === 0 && canManage
          ? "Campamentos, retiros, grupos pequeños, colectas: aquí se organiza todo."
          : undefined
      }
      figures={
        events.length > 0 ? (
          <Figures
            items={[
              { label: events.length === 1 ? "evento" : "eventos", value: events.length },
              { label: "inscritos", value: total.totalMembers },
              { label: "recaudado", value: formatCurrency(total.collected) },
            ]}
          />
        ) : null
      }
      actions={
        canManage && events.length > 0 ? (
          <EventDialog label="Nuevo evento" className="btn-primary" />
        ) : null
      }
    >
      {types.length > 0 || events.length > 0 ? (
        <EventFilters
          basePath={basePath}
          types={types}
          current={{ tipo: eventType, archivados: includeArchived }}
        />
      ) : null}

      {events.length === 0 ? (
        <EmptyState
          title={filtering ? "Ningún evento coincide" : "Todavía no hay eventos"}
          description={
            filtering
              ? "Prueba con otro tipo de evento o incluye los archivados."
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
        // En un monitor ancho, el próximo a la izquierda y los demás al lado.
        <div
          className={
            split ? "grid grid-cols-1 items-start gap-10 2xl:grid-cols-2" : "space-y-10"
          }
        >
          {next ? (
            <section>
              {split ? (
                <div className="hidden 2xl:block">
                  <SectionHeader title="El próximo" />
                </div>
              ) : null}
              <NextEvent event={next} href={hrefOf(next)} />
            </section>
          ) : null}
          {others ? (
            <div className="space-y-10">
              {upcoming.length > 0 ? (
                <section>
                  <SectionHeader title={next ? "Después" : "En curso"} />
                  <EventList events={upcoming} hrefOf={hrefOf} wide={!split} />
                </section>
              ) : null}
              {past.length > 0 ? (
                <section>
                  <SectionHeader
                    title={includeArchived ? "Pasados y archivados" : "Pasados"}
                  />
                  <EventList events={past} hrefOf={hrefOf} wide={!split} />
                </section>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </Page>
  );
}

/** El evento que viene, en grande: es a lo que se entra casi siempre. */
function NextEvent({ event, href }: { event: EventSummary; href: string }) {
  const { stats } = event;
  return (
    <Link
      href={href}
      className="card group block p-5 transition hover:border-line-strong sm:p-7"
    >
      <div className="flex items-start gap-4 sm:gap-6">
        <DateTile date={event.date} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-brand">{countdown(event.date)}</p>
          <h2 className="mt-0.5 text-balance break-words text-2xl font-extrabold leading-[1.1] sm:text-4xl">
            {event.name}
          </h2>
          <p className="mt-1.5 text-sm text-muted">{describe(event)}</p>
        </div>
      </div>

      {event.description ? (
        <p className="mt-4 line-clamp-2 max-w-2xl text-sm text-muted">
          {event.description}
        </p>
      ) : null}

      <div className="mt-6 flex items-center gap-5 border-t border-line pt-6 sm:gap-8">
        <div className="min-w-0 flex-1">
          <p className="font-display text-3xl font-extrabold leading-none tracking-tight sm:text-4xl">
            {formatCurrency(stats.collected)}
          </p>
          <p className="mt-1.5 text-sm text-muted">
            {stats.expected != null
              ? `de ${formatCurrency(stats.expected)}`
              : "recaudado hasta ahora"}
          </p>
          <ProgressBar stats={stats} className="mt-4 h-2" />
          <p className="mt-2 text-sm text-muted">
            <strong className="text-fg">{stats.paid}</strong> de{" "}
            <strong className="text-fg">{stats.totalMembers}</strong> ya pagaron
          </p>
        </div>
        <span
          aria-hidden="true"
          className="hidden h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-white transition group-hover:translate-x-1 sm:grid"
        >
          <ArrowRight className="h-5 w-5" />
        </span>
      </div>
    </Link>
  );
}

function EventList({
  events,
  hrefOf,
  wide,
}: {
  events: EventSummary[];
  hrefOf: (event: EventSummary) => string;
  /** Tiene toda la pantalla para ella: cabe en dos columnas. */
  wide: boolean;
}) {
  return (
    <ul className={`list ${wide ? "list-2" : ""}`}>
      {events.map((event) => (
        <li key={event.id}>
          <Link
            href={hrefOf(event)}
            className="flex items-center gap-4 p-4 transition hover:bg-surface-2 sm:px-5"
          >
            <DateTile date={event.date} />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="line-clamp-2 break-words font-display text-lg font-bold leading-tight">
                  {event.name}
                </span>
                {event.isArchived ? (
                  <span className="chip bg-surface-2 text-muted ring-line">archivado</span>
                ) : null}
              </span>
              <span className="mt-0.5 block text-sm text-muted">{describe(event)}</span>
              <span className="mt-1 block text-sm font-semibold sm:hidden">
                {formatCurrency(event.stats.collected)}
              </span>
            </span>
            <span className="hidden w-40 shrink-0 sm:block">
              <span className="mb-2 block text-right font-display text-lg font-bold">
                {formatCurrency(event.stats.collected)}
              </span>
              <ProgressBar stats={event.stats} />
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function describe({ eventType, date, groupCount, stats }: EventSummary): string {
  return [
    eventType,
    date ? formatEventDate(date) : null,
    `${groupCount} ${groupCount === 1 ? "grupo" : "grupos"}`,
    `${stats.totalMembers} ${stats.totalMembers === 1 ? "inscrito" : "inscritos"}`,
  ]
    .filter(Boolean)
    .join(" · ");
}
