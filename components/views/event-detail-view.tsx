import { notFound } from "next/navigation";
import { FileDown } from "lucide-react";

import { ArchiveButton } from "@/components/archive-button";
import { DeleteButton } from "@/components/delete-button";
import { EventDialog } from "@/components/event-dialog";
import { GroupDialog } from "@/components/group-dialog";
import { GroupsCharts } from "@/components/groups-charts";
import { PackingListEditor } from "@/components/packing-list-editor";
import { Figures, Page, SectionHeader } from "@/components/page";
import { PollsManager } from "@/components/polls-manager";
import { ShareLink } from "@/components/share-link";
import { HeroRing } from "@/components/stats-ring";
import { Tabs } from "@/components/tabs";
import { EmptyState, StatsPanel } from "@/components/ui";
import { GroupCard } from "@/components/views/group-card";
import { getEventDetail, getEventPolls, getLeaderOptions } from "@/lib/data";
import { countdown, formatEventDate } from "@/lib/event-date";
import { formatCurrency } from "@/lib/format";
import { toChartGroups } from "@/lib/stats";

/** Detalle de un evento: grupos, cifras, encuestas y lo que ven los papás. */
export async function EventDetailView({
  eventId,
  basePath,
  canManage,
  canManagePolls,
}: {
  eventId: string;
  basePath: string;
  canManage: boolean;
  canManagePolls: boolean;
}) {
  const [detail, leaders, polls] = await Promise.all([
    getEventDetail(eventId),
    canManage ? getLeaderOptions() : Promise.resolve([]),
    getEventPolls(eventId),
  ]);
  if (!detail) notFound();

  const { event, groups } = detail;
  const { stats } = event;
  const remaining = countdown(event.date);

  return (
    <Page
      back={{ href: basePath, label: "Eventos" }}
      title={event.name}
      meta={
        <>
          <p>
            {[
              event.eventType,
              formatEventDate(event.date),
              event.feeAmount != null
                ? `${formatCurrency(event.feeAmount)} por persona`
                : "Sin costo definido",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {event.isArchived || remaining ? (
            <p className="mt-3 inline-flex min-h-7 items-center rounded-full bg-white/15 px-3 text-sm font-bold text-white">
              {event.isArchived ? "Archivado" : remaining}
            </p>
          ) : null}
        </>
      }
      figure={<HeroRing stats={stats} />}
      figures={
        <Figures
          items={[
            { label: "inscritos", value: stats.totalMembers },
            { label: "recaudado", value: formatCurrency(stats.collected) },
            ...(stats.pending != null
              ? [{ label: "por recaudar", value: formatCurrency(stats.pending) }]
              : []),
          ]}
        />
      }
      actions={
        <>
          <a
            href={`/api/export/evento/${event.id}`}
            className="btn-glass btn-sm"
            download
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            Excel
          </a>
          {canManage ? (
            <>
              <EventDialog event={event} label="Editar" className="btn-glass btn-sm" />
              <ArchiveButton eventId={event.id} isArchived={event.isArchived} />
              <DeleteButton
                url={`/api/events/${event.id}`}
                title="Eliminar evento"
                description={`Se eliminará "${event.name}", sus ${event.groupCount} grupo(s), los ${stats.totalMembers} integrante(s) inscritos, sus fotos y sus encuestas. Si solo quieres que deje de aparecer en el listado, usa "Archivar".`}
                redirectTo={basePath}
                className="btn-glass btn-sm"
                compact
              />
            </>
          ) : null}
        </>
      }
    >
      <Tabs
        label="Partes del evento"
        items={[
          {
            id: "grupos",
            label: "Grupos",
            content: (
              <>
                <SectionHeader
                  title="Grupos"
                  count={groups.length}
                  action={
                    canManage ? (
                      <GroupDialog
                        eventId={event.id}
                        leaders={leaders}
                        label="Nuevo grupo"
                      />
                    ) : null
                  }
                />
                {groups.length === 0 ? (
                  <EmptyState
                    title="Este evento aún no tiene grupos"
                    description={
                      canManage
                        ? "Crea los grupos (por ejemplo “Grupo Águilas”) y asígnale un líder a cada uno."
                        : "El administrador todavía no ha creado los grupos."
                    }
                  />
                ) : (
                  <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {groups.map((group) => (
                      <li key={group.id}>
                        <GroupCard
                          group={group}
                          href={`${basePath}/grupos/${group.id}`}
                          footer={
                            canManage ? (
                              <>
                                <GroupDialog
                                  eventId={event.id}
                                  leaders={leaders}
                                  group={group}
                                  label="Editar"
                                  className="btn-secondary btn-sm"
                                />
                                <DeleteButton
                                  url={`/api/groups/${group.id}`}
                                  title="Eliminar grupo"
                                  description={`Se eliminará "${group.name}", sus ${group.stats.totalMembers} integrante(s) y sus fotos.`}
                                />
                              </>
                            ) : null
                          }
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ),
          },
          {
            id: "cifras",
            label: "Cifras",
            content: (
              <>
                <SectionHeader title="Cómo va el evento" />
                <div className="space-y-4">
                  <StatsPanel stats={stats} />
                  <GroupsCharts groups={toChartGroups(groups)} />
                </div>
              </>
            ),
          },
          {
            id: "encuestas",
            label: "Encuestas",
            content: (
              <PollsManager
                eventId={event.id}
                eventName={event.name}
                polls={polls}
                canManage={canManagePolls}
              />
            ),
          },
          {
            id: "papas",
            label: "Para papás",
            content: (
              <>
                <SectionHeader
                  title="Lo que ven los papás"
                  description="La página pública enseña la fecha, la descripción y qué llevar. Nunca pagos ni integrantes."
                />
                <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                  <div className="space-y-4">
                    <ShareLink
                      path={`/evento/${event.publicCode}`}
                      label="Enlace de información"
                      message={`${event.name}${
                        event.date ? ` — ${formatEventDate(event.date)}` : ""
                      }. Aquí toda la información:`}
                    />
                    <div className="card p-5">
                      <h3 className="text-lg font-bold">Descripción</h3>
                      <p className="mt-2 whitespace-pre-line text-sm text-muted">
                        {event.description ?? "Este evento no tiene descripción."}
                      </p>
                    </div>
                  </div>
                  <PackingListEditor
                    eventId={event.id}
                    items={event.packingList}
                    canEdit={canManage}
                  />
                </div>
              </>
            ),
          },
        ]}
      />
    </Page>
  );
}
