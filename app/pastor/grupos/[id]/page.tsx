import { GroupDetailView } from "@/components/views/group-detail-view";
import { getGroupDetail } from "@/lib/data";
import { requirePageGlobalViewer } from "@/lib/page-guards";
import { canCheckInAnyGroup, canManage } from "@/lib/permissions";

export default async function PastorGroupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageGlobalViewer();
  const { id } = await params;
  const group = await getGroupDetail(id);
  const editable = canManage(user.role);

  return (
    <GroupDetailView
      groupId={id}
      backHref={group ? `/pastor/eventos/${group.eventId}` : "/pastor"}
      backLabel={group?.eventName ?? "Eventos"}
      qrSheetHref={`/pastor/grupos/${id}/qr`}
      canEditMembers={editable}
      canEditMission={editable}
      // El pastor sí puede marcar llegadas, en cualquier grupo.
      canCheckIn={canCheckInAnyGroup(user.role)}
    />
  );
}
