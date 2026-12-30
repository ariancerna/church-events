import { notFound } from "next/navigation";

import { GroupMission } from "@/components/group-mission";
import { GroupWorkspace } from "@/components/group-workspace";
import { SectionHeader } from "@/components/page";
import { PhotoGrid } from "@/components/photo-grid";
import { ShareLink } from "@/components/share-link";
import { getGroupDetail } from "@/lib/data";
import { formatEventDate } from "@/lib/event-date";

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
    <GroupWorkspace
      groupId={group.id}
      title={group.name}
      meta={[
        // Desde el evento ya se sabe cuál es: lo dice el enlace de volver. Y el
        // líder, que vuelve a "Mis grupos", ya sabe quién es él.
        backLabel === group.eventName
          ? `Líder: ${group.leaderName ?? "sin asignar"}`
          : group.eventName,
        formatEventDate(group.eventDate),
      ].join(" · ")}
      back={{ href: backHref, label: backLabel }}
      mission={
        <GroupMission
          groupId={group.id}
          mission={group.mission}
          canEdit={canEditMission}
        />
      }
      initialMembers={group.members}
      feeAmount={group.feeAmount}
      canEdit={canEditMembers}
      canCheckIn={canCheckIn}
      qrSheetHref={qrSheetHref}
      photoCount={group.photos.length}
      photos={
        <>
          <SectionHeader
            title="Fotos"
            count={group.photos.length}
            description="Comparte el enlace por WhatsApp y cualquiera podrá subir fotos sin necesidad de usuario."
          />
          <div className="space-y-5">
            <ShareLink
              path={`/galeria/${group.uploadCode}`}
              label="Enlace para subir fotos"
              message={`Sube tus fotos de ${group.eventName} — ${group.name}:`}
            />
            <PhotoGrid photos={group.photos} canDelete={canEditMembers} />
          </div>
        </>
      }
    />
  );
}
