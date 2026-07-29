import Link from "next/link";
import { notFound } from "next/navigation";
import { FileDown, Images, Share2, UsersRound } from "lucide-react";

import { ArchiveButton } from "@/components/archive-button";
import { CheckInPanel } from "@/components/checkin-panel";
import { DeleteButton } from "@/components/delete-button";
import { EventDialog } from "@/components/event-dialog";
import { EventFilters } from "@/components/event-filters";
import { GroupDialog } from "@/components/group-dialog";
import { GroupsMoneyChart, GroupsPaymentChart } from "@/components/groups-chart";
import { MembersManager } from "@/components/members-manager";
import { MissionEditor } from "@/components/mission-editor";
import { PackingListEditor } from "@/components/packing-list-editor";
import { PhotoGrid } from "@/components/photo-grid";
import { PollsManager } from "@/components/polls-manager";
import { ShareLink } from "@/components/share-link";
import { EmptyState, PageHeader, PaymentBar, StatsPanel } from "@/components/ui";
import {
  getAllGroupSummaries,
  getEventDetail,
  getEventPolls,
  getEventSummaries,
  getEventTypes,
  getGroupDetail,
  getLeaderOptions,
} from "@/lib/data";
import { formatCurrency, formatDate, percent } from "@/lib/format";
import { sumStats } from "@/lib/stats";
import type { EventSummary, GroupSummary } from "@/lib/types";

// ---------------------------------------------------------------------------
// Listado de eventos (admin y pastor comparten esta vista)
// ---------------------------------------------------------------------------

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
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <SmallStat label="Eventos" value={events.length} />
            <SmallStat label="Inscritos en total" value={total.totalMembers} />
            <SmallStat
              label="Recaudado en total"
              value={formatCurrency(total.collected)}
            />
          </div>

          <ul className="grid gap-4 md:grid-cols-2">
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
      className="card block h-full p-5 transition hover:border-brand/50 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{event.name}</h2>
          <p className="text-sm text-muted">{formatDate(event.date)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {event.feeAmount != null ? (
            <span className="chip bg-brand/10 text-brand ring-brand/25">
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

// ---------------------------------------------------------------------------
// Detalle de un evento
// ---------------------------------------------------------------------------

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
  const detail = await getEventDetail(eventId);
  if (!detail) notFound();

  const { event, groups } = detail;
  const [leaders, polls] = await Promise.all([
    canManage ? getLeaderOptions() : Promise.resolve([]),
    getEventPolls(eventId),
  ]);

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
      <div className="mb-8 grid gap-4 lg:grid-cols-2">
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
        <ul className="grid gap-4 md:grid-cols-2">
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
        <div className="mt-8 grid gap-4 xl:grid-cols-2">
          <GroupsPaymentChart groups={groups} />
          <GroupsMoneyChart groups={groups} />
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

export function GroupCard({
  group,
  href,
  feeAmount,
  manageSlot,
  showLeader = true,
}: {
  group: GroupSummary;
  href: string;
  feeAmount?: number | null;
  manageSlot?: React.ReactNode;
  /**
   * En el panel del propio líder sobra: ya sabe que el grupo es suyo, y como
   * esa consulta no carga el nombre saldría un "Líder: sin asignar" falso.
   */
  showLeader?: boolean;
}) {
  return (
    <div className="card flex h-full flex-col p-5">
      <Link href={href} className="group/link min-w-0">
        <h3 className="truncate text-lg font-semibold group-hover/link:text-brand">
          {group.name}
        </h3>
        {showLeader ? (
          <p className="mt-0.5 text-sm text-muted">
            Líder: {group.leaderName ?? "sin asignar"}
          </p>
        ) : null}
      </Link>

      {group.mission ? (
        <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
          <span className="font-medium text-muted">Misión: </span>
          {group.mission}
        </p>
      ) : null}

      <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
        <div>
          <dt className="text-xs text-muted">Inscritos</dt>
          <dd className="text-lg font-bold tabular-nums">{group.stats.totalMembers}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Pagaron</dt>
          <dd className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {group.stats.paid}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Llegaron</dt>
          <dd className="text-lg font-bold tabular-nums">
            {group.stats.checkedIn}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Recaudado</dt>
          <dd className="text-lg font-bold tabular-nums">
            {formatCurrency(group.stats.collected)}
          </dd>
        </div>
      </dl>

      <div className="mt-3">
        <PaymentBar stats={group.stats} />
        {feeAmount != null && group.stats.expected != null ? (
          <p className="mt-2 text-xs text-muted">
            {percent(group.stats.collected, group.stats.expected)}% de{" "}
            {formatCurrency(group.stats.expected)} · faltan{" "}
            {formatCurrency(group.stats.pending ?? 0)}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 pt-1">
        <Link href={href} className="btn-secondary btn-sm">
          Ver integrantes
        </Link>
        {manageSlot}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Detalle de un grupo
// ---------------------------------------------------------------------------

export async function GroupDetailView({
  groupId,
  backHref,
  backLabel,
  qrSheetHref,
  canEditMembers,
  canEditMission,
  canCheckIn,
}: {
  groupId: string;
  backHref: string;
  backLabel: string;
  qrSheetHref: string;
  canEditMembers: boolean;
  canEditMission: boolean;
  canCheckIn: boolean;
}) {
  const group = await getGroupDetail(groupId);
  if (!group) notFound();

  return (
    <>
      <PageHeader
        title={group.name}
        subtitle={`${group.eventName} · ${formatDate(group.eventDate)} · Líder: ${
          group.leaderName ?? "sin asignar"
        }`}
        backHref={backHref}
        backLabel={backLabel}
        action={
          <a
            href={`/api/export/grupo/${group.id}`}
            className="btn-secondary btn-sm"
            download
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            Excel del grupo
          </a>
        }
      />

      <div className="mb-6">
        {canEditMission ? (
          <MissionEditor groupId={group.id} mission={group.mission} />
        ) : group.mission ? (
          <div className="card p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              Misión del grupo
            </p>
            <p className="mt-1">{group.mission}</p>
          </div>
        ) : null}
      </div>

      <div className="mb-8">
        <StatsPanel stats={group.stats} />
      </div>

      {/* --- Check-in --- */}
      <div className="mb-10">
        <CheckInPanel
          groupId={group.id}
          members={group.members}
          canCheckIn={canCheckIn}
          qrSheetHref={qrSheetHref}
        />
      </div>

      {/* --- Integrantes y pagos --- */}
      <div className="mb-10">
        <MembersManager
          groupId={group.id}
          initialMembers={group.members}
          feeAmount={group.feeAmount}
          canEdit={canEditMembers}
        />
      </div>

      {/* --- Galería --- */}
      <section className="space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Images className="h-5 w-5 text-muted" aria-hidden="true" />
            Fotos <span className="text-muted">({group.photos.length})</span>
          </h2>
          <p className="text-sm text-muted">
            Comparte el enlace por WhatsApp y cualquiera podrá subir fotos sin
            necesidad de usuario. El enlace solo da acceso a esta galería.
          </p>
        </div>

        <ShareLink
          path={`/galeria/${group.uploadCode}`}
          label="Enlace para subir fotos"
          message={`Sube tus fotos de ${group.eventName} — ${group.name}:`}
        />

        <PhotoGrid photos={group.photos} canDelete={canEditMembers} />
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Estadísticas globales
// ---------------------------------------------------------------------------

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
      <div className="grid gap-4 xl:grid-cols-2">
        <GroupsPaymentChart groups={groups} />
        <GroupsMoneyChart groups={groups} />
      </div>
    </>
  );
}
