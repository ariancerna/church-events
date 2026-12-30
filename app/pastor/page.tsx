import { EventsView } from "@/components/views/events-view";
import { requirePageGlobalViewer } from "@/lib/page-guards";
import { canManage } from "@/lib/permissions";

export default async function PastorEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; archivados?: string }>;
}) {
  const user = await requirePageGlobalViewer();
  const filters = await searchParams;
  return (
    <EventsView
      basePath="/pastor"
      canManage={canManage(user.role)}
      filters={filters}
    />
  );
}
