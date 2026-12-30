import { StatsView } from "@/components/views/stats-view";
import { requirePageManager } from "@/lib/page-guards";

export default async function AdminStatsPage() {
  await requirePageManager();
  return <StatsView basePath="/admin" />;
}
