import { notFound } from "next/navigation";
import { FileDown, Share2, UsersRound } from "lucide-react";

import { ArchiveButton } from "@/components/archive-button";
import { DeleteButton } from "@/components/delete-button";
import { EventDialog } from "@/components/event-dialog";
import { GroupDialog } from "@/components/group-dialog";
import { GroupsCharts } from "@/components/groups-charts";
import { PackingListEditor } from "@/components/packing-list-editor";
import { PollsManager } from "@/components/polls-manager";
import { ShareLink } from "@/components/share-link";
import { EmptyState, PageHeader, StatsPanel } from "@/components/ui";
import { GroupCard } from "@/components/views/group-card";
import { getEventDetail, getEventPolls, getLeaderOptions } from "@/lib/data";
import { formatCurrency, formatDate } from "@/lib/format";
import { toChartGroups } from "@/lib/stats";

/** Detalle de un evento: totales, página pública, grupos, gráficos y encuestas. */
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

  return (
    <>
      <PageHeader
        title={event.name}
        subtitle={[
          event.eventType,
          formatDate(event.date),
          event.feeAmount != null
            ? `${formatCurrency(event.feeAmount)} por persona`
            : "Sin costo definido",
          event.isArchived ? "ARCHIVADO" : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        backHref={basePath}
        backLabel="Eventos"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/export/evento/${event.id}`}
              className="btn-secondary btn-sm"
              download
            >
              <FileDown className="h-4 w-4" aria-hidden="true" />
              Excel
            </a>
            {canManage ? (
              <>
                <ArchiveButton eventId={event.id} isArchived={event.isArchived} />
                <EventDialog
                  event={event}
                  label="Editar"
                  className="btn-secondary btn-sm"
                />
                <DeleteButton
                  url={`/api/events/${event.id}`}
                  title="Eliminar evento"
                  description={`Se eliminará "${event.name}", sus ${event.groupCount} grupo(s), los ${event.stats.totalMembers} integrante(s) inscritos, sus fotos y sus encuestas. Si solo quieres que deje de aparecer en el listado, usa "Archivar".`}
                  redirectTo={basePath}
                />
              </>
            ) : null}
          </div>
        }
      />

      {event.description ? (
        <p className="mb-6 whitespace-pre-line text-sm text-muted">
          {event.description}
        </p>
      ) : null}

      <div className="mb-8">
        <StatsPanel stats={event.stats} />
      </div>

      {/* --- Información pública y qué llevar --- */}
      <div className="mb-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="mb-1 flex items-center gap-2 font-semibold">
            <Share2 className="h-4 w-4 text-muted" aria-hidden="true" />
            Página pública del evento
          </h3>
          <p className="mb-4 text-sm text-muted">
            Compártela con los papás: verán la fecha y la lista de qué llevar. No
            muestra pagos ni integrantes.
          </p>
          <ShareLink
            path={`/evento/${event.publicCode}`}
            label="Enlace de información"
            message={`${event.name}${
              event.date ? ` — ${formatDate(event.date)}` : ""
            }. Aquí toda la información:`}
          />
        </div>

        <PackingListEditor
          eventId={event.id}
          items={event.packingList}
          canEdit={canManage}
        />
      </div>

      {/* --- Grupos --- */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <UsersRound className="h-5 w-5 text-muted" aria-hidden="true" />
          Grupos <span className="text-muted">({groups.length})</span>
        </h2>
        {canManage ? (
          <GroupDialog eventId={event.id} leaders={leaders} label="Nuevo grupo" />
        ) : null}
      </div>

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
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {groups.map((group) => (
            <li key={group.id}>
              <GroupCard
                group={group}
                href={`${basePath}/grupos/${group.id}`}
                feeAmount={event.feeAmount}
                manageSlot={
                  canManage ? (
                    <div className="flex gap-2">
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
                    </div>
                  ) : null
                }
              />
            </li>
          ))}
        </ul>
      )}

      {groups.length > 0 ? (
        <div className="mt-8">
          <GroupsCharts groups={toChartGroups(groups)} />
        </div>
      ) : null}

      {/* --- Encuestas de predicción --- */}
      <div className="mt-10">
        <PollsManager
          eventId={event.id}
          eventName={event.name}
          polls={polls}
          canManage={canManagePolls}
        />
      </div>
    </>
  );
}
