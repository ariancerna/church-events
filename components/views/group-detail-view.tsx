import { notFound } from "next/navigation";
import { FileDown, Images } from "lucide-react";

import { CheckInPanel } from "@/components/checkin-panel";
import { MembersManager } from "@/components/members-manager";
import { MissionEditor } from "@/components/mission-editor";
import { PhotoGrid } from "@/components/photo-grid";
import { ShareLink } from "@/components/share-link";
import { PageHeader, StatsPanel } from "@/components/ui";
import { getGroupDetail } from "@/lib/data";
import { formatDate } from "@/lib/format";

/** Detalle de un grupo: misión, totales, llegada, integrantes, pagos y fotos. */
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
