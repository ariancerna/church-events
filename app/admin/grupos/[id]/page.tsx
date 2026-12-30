import { GroupDetailView } from "@/components/views/group-detail-view";
import { getGroupDetail } from "@/lib/data";
import { requirePageManager } from "@/lib/page-guards";

export default async function AdminGroupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageManager();
  const { id } = await params;
  const group = await getGroupDetail(id);

  return (
    <GroupDetailView
      groupId={id}
      backHref={group ? `/admin/eventos/${group.eventId}` : "/admin"}
      backLabel={group?.eventName ?? "Eventos"}
      qrSheetHref={`/admin/grupos/${id}/qr`}
      canEditMembers
      canEditMission
      canCheckIn
    />
  );
}
