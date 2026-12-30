import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { GroupsCharts } from "@/components/groups-charts";
import { Figures, Page, SectionHeader } from "@/components/page";
import { HeroRing } from "@/components/stats-ring";
import { EmptyState, PaymentBar, StatsPanel } from "@/components/ui";
import { getAllGroupSummaries, getEventSummaries } from "@/lib/data";
import { formatCurrency } from "@/lib/format";
import { sumStats, toChartGroups } from "@/lib/stats";

/** Estadísticas de todos los eventos y grupos, incluidos los archivados. */
export async function StatsView({ basePath }: { basePath: string }) {
  const [events, groups] = await Promise.all([
    getEventSummaries({ includeArchived: true }),
    getAllGroupSummaries(),
  ]);
  const total = sumStats(events.map((e) => e.stats));

  if (events.length === 0) {
    return (
      <Page title="Estadísticas">
        <EmptyState
          title="Todavía no hay datos"
          description="Cuando existan eventos con integrantes inscritos, aquí verás el resumen."
        />
      </Page>
    );
  }

  return (
    <Page
      title="Estadísticas"
      meta="Todos los eventos y grupos, también los archivados."
      figure={<HeroRing stats={total} />}
      figures={
        <Figures
          items={[
            { label: events.length === 1 ? "evento" : "eventos", value: events.length },
            { label: groups.length === 1 ? "grupo" : "grupos", value: groups.length },
            { label: "inscritos", value: total.totalMembers },
          ]}
        />
      }
    >
      <div className="space-y-10">
        <section>
          <h2 className="sr-only">Totales</h2>
          <StatsPanel stats={total} />
        </section>

        <section>
          <SectionHeader title="Por evento" />
          <ul className="list">
            {events.map((event) => (
              <li key={event.id}>
                <Link
                  href={`${basePath}/eventos/${event.id}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 p-4 transition hover:bg-surface-2 sm:px-5 md:grid-cols-[minmax(0,1fr)_14rem_9rem_auto]"
                >
                  <span className="min-w-0">
                    <span className="line-clamp-2 break-words font-display text-lg font-bold leading-tight">
                      {event.name}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted">
                      {event.groupCount} {event.groupCount === 1 ? "grupo" : "grupos"} ·
                      llegaron {event.stats.checkedIn} de {event.stats.totalMembers}
                      {event.isArchived ? " · archivado" : ""}
                    </span>
                  </span>
                  <ChevronRight
                    className="h-5 w-5 text-muted md:order-last"
                    aria-hidden="true"
                  />
                  <span className="col-span-2 md:col-span-1">
                    <PaymentBar stats={event.stats} className="h-2.5" />
                    <span className="mt-1.5 block text-sm text-muted">
                      {event.stats.paid} de {event.stats.totalMembers} pagaron todo
                    </span>
                  </span>
                  <span className="col-span-2 md:col-span-1 md:text-right">
                    <span className="font-display text-lg font-bold md:block">
                      {formatCurrency(event.stats.collected)}
                    </span>{" "}
                    <span className="text-sm text-muted">
                      {event.stats.pending == null
                        ? "sin costo definido"
                        : event.stats.pending > 0
                          ? `faltan ${formatCurrency(event.stats.pending)}`
                          : "completo"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <SectionHeader title="Por grupo" />
          <GroupsCharts groups={toChartGroups(groups)} />
        </section>
      </div>
    </Page>
  );
}
