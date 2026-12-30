import { EventDetailView } from "@/components/views/event-detail-view";
import { requirePageGlobalViewer } from "@/lib/page-guards";
import { canManage, canManagePolls } from "@/lib/permissions";

export default async function PastorEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageGlobalViewer();
  const { id } = await params;
  return (
    <EventDetailView
      eventId={id}
      basePath="/pastor"
      canManage={canManage(user.role)}
      // El pastor sí gestiona encuestas, aunque el resto sea solo lectura.
      canManagePolls={canManagePolls(user.role)}
    />
  );
}
