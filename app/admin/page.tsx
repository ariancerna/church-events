import { EventsView } from "@/components/views/events-view";
import { requirePageManager } from "@/lib/page-guards";

export default async function AdminEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; archivados?: string }>;
}) {
  await requirePageManager();
  const filters = await searchParams;
  return <EventsView basePath="/admin" canManage filters={filters} />;
}
