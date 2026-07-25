import { EventsView } from "@/components/views";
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
