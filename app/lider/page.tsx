import Link from "next/link";
import { ExternalLink, QrCode, Wallet } from "lucide-react";

import { DateTile } from "@/components/date-tile";
import { Figures, Page } from "@/components/page";
import { HeroRing } from "@/components/stats-ring";
import { EmptyState } from "@/components/ui";
import { GroupCard } from "@/components/views/group-card";
import { getEventsForLeader } from "@/lib/data";
import { countdown, formatEventDate } from "@/lib/event-date";
import { formatCurrency } from "@/lib/format";
import { requirePageLeader } from "@/lib/page-guards";
import { firstName } from "@/lib/people";
import { sumStats } from "@/lib/stats";

export default async function LeaderHomePage() {
  const user = await requirePageLeader();
  const events = await getEventsForLeader(user.id);
  const allGroups = events.flatMap((e) => e.groups);
  const total = sumStats(allGroups.map((g) => g.stats));

  if (allGroups.length === 0) {
    return (
      <Page title={`Hola, ${firstName(user.name)}`}>
        <EmptyState
          title="Todavía no tienes grupos asignados"
          description="Cuando el administrador te asigne un grupo, aparecerá aquí. Avísale si crees que es un error."
        />
      </Page>
    );
  }

  return (
    <Page
      title={`Hola, ${firstName(user.name)}`}
      meta={
        allGroups.length === 1
          ? "Este es tu grupo. Entra para cobrar o pasar lista."
          : `Tienes ${allGroups.length} grupos a cargo.`
      }
      figure={<HeroRing stats={total} />}
      figures={
        <Figures
          items={[
            { label: "integrantes", value: total.totalMembers },
            { label: "recaudado", value: formatCurrency(total.collected) },
            { label: "todavía deben", value: total.partial + total.unpaid },
          ]}
        />
      }
    >
      <div className="space-y-10">
        {events.map((event) => {
          const date = event.date ? new Date(event.date).toISOString() : null;
          return (
            <section key={event.id}>
              <div className="mb-4 flex items-center gap-4">
                <DateTile date={date} />
                <div className="min-w-0 flex-1">
                  <h2 className="section-title break-words leading-tight">{event.name}</h2>
                  <p className="mt-0.5 text-sm text-muted">
                    {[countdown(date), formatEventDate(date)].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>

              <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {event.groups.map((group) => (
                  <li key={group.id}>
                    <GroupCard
                      group={group}
                      href={`/lider/grupos/${group.id}`}
                      showLeader={false}
                      footer={
                        <>
                          <Link
                            href={`/lider/grupos/${group.id}`}
                            className="btn-primary btn-sm flex-1"
                          >
                            <Wallet className="h-4 w-4" aria-hidden="true" />
                            Cobrar
                          </Link>
                          <Link
                            href={`/lider/grupos/${group.id}?ver=llegada`}
                            className="btn-secondary btn-sm flex-1"
                          >
                            <QrCode className="h-4 w-4" aria-hidden="true" />
                            Pasar lista
                          </Link>
                        </>
                      }
                    />
                  </li>
                ))}
              </ul>

              {/* La página pública del evento lleva la lista de qué llevar, que
                  es justo lo que el líder tiene que repartir. */}
              <Link
                href={`/evento/${event.publicCode}`}
                className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand hover:underline"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Fecha y qué llevar, para mandar a los papás
              </Link>
            </section>
          );
        })}
      </div>
    </Page>
  );
}
