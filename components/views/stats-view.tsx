import Link from "next/link";

import { GroupsCharts } from "@/components/groups-charts";
import { EmptyState, PageHeader, StatsPanel } from "@/components/ui";
import { getAllGroupSummaries, getEventSummaries } from "@/lib/data";
import { formatCurrency, percent } from "@/lib/format";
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
      <>
        <PageHeader title="Estadísticas" />
        <EmptyState
          title="Todavía no hay datos"
          description="Cuando existan eventos con integrantes inscritos, aquí verás el resumen."
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Estadísticas"
        subtitle="Resumen de todos los eventos y grupos, incluidos los archivados."
      />

      <div className="mb-8">
        <StatsPanel stats={total} />
      </div>

      <h2 className="mb-3 text-lg font-semibold">Por evento</h2>
      <div className="mb-8 overflow-x-auto">
        <table className="w-full min-w-[42rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <th className="py-2 pr-3 font-medium">Evento</th>
              <th className="py-2 pr-3 text-right font-medium">Grupos</th>
              <th className="py-2 pr-3 text-right font-medium">Inscritos</th>
              <th className="py-2 pr-3 text-right font-medium">Pagó todo</th>
              <th className="py-2 pr-3 text-right font-medium">Llegaron</th>
              <th className="py-2 pr-3 text-right font-medium">Recaudado</th>
              <th className="py-2 text-right font-medium">Falta</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id} className="border-b border-line last:border-0">
                <td className="py-2.5 pr-3">
                  <Link
                    href={`${basePath}/eventos/${event.id}`}
                    className="font-medium hover:text-brand"
                  >
                    {event.name}
                  </Link>
                  {event.isArchived ? (
                    <span className="ml-2 text-xs text-muted">(archivado)</span>
                  ) : null}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">
                  {event.groupCount}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">
                  {event.stats.totalMembers}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">
                  {event.stats.paid} (
                  {percent(event.stats.paid, event.stats.totalMembers)}%)
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">
                  {event.stats.checkedIn}/{event.stats.totalMembers}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">
                  {formatCurrency(event.stats.collected)}
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {event.stats.pending != null
                    ? formatCurrency(event.stats.pending)
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mb-3 text-lg font-semibold">Por grupo</h2>
      <GroupsCharts groups={toChartGroups(groups)} />
    </>
  );
}
