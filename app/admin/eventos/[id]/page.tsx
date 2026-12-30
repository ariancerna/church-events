import { EventDetailView } from "@/components/views/event-detail-view";
import { requirePageManager } from "@/lib/page-guards";
import { canManagePolls } from "@/lib/permissions";

export default async function AdminEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageManager();
  const { id } = await params;
  return (
    <EventDetailView
      eventId={id}
      basePath="/admin"
      canManage
      canManagePolls={canManagePolls(user.role)}
    />
  );
}
