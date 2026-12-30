import Link from "next/link";
import { CalendarDays, ExternalLink } from "lucide-react";

import { GroupCard } from "@/components/views/group-card";
import { EmptyState, PageHeader, StatsPanel } from "@/components/ui";
import { getEventsForLeader } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { requirePageLeader } from "@/lib/page-guards";
import { sumStats } from "@/lib/stats";

export default async function LeaderHomePage() {
  const user = await requirePageLeader();
  const events = await getEventsForLeader(user.id);
  const allGroups = events.flatMap((e) => e.groups);

  return (
    <>
      <PageHeader
        title={`Hola, ${user.name}`}
        subtitle="Estos son tus eventos. Entra a tu grupo para pasar lista y registrar pagos."
      />

      {allGroups.length === 0 ? (
        <EmptyState
          title="Todavía no tienes grupos asignados"
          description="Cuando el administrador te asigne un grupo, aparecerá aquí. Avísale si crees que es un error."
        />
      ) : (
        <>
          <div className="mb-8">
            <StatsPanel stats={sumStats(allGroups.map((g) => g.stats))} />
          </div>

          <div className="space-y-8">
            {events.map((event) => (
              <section key={event.id}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold">
                      {event.name}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
                      <CalendarDays className="h-4 w-4" aria-hidden="true" />
                      {formatDate(event.date)}
                    </p>
                  </div>

                  {/* La página pública del evento lleva la lista de qué llevar,
                      que es justo lo que el líder tiene que repartir. */}
                  <Link
                    href={`/evento/${event.publicCode}`}
                    className="btn-secondary btn-sm"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    Ver info del evento
                  </Link>
                </div>

                <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {event.groups.map((group) => (
                    <li key={group.id}>
                      <GroupCard
                        group={group}
                        href={`/lider/grupos/${group.id}`}
                        showLeader={false}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
