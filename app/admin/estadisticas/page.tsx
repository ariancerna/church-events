import { StatsView } from "@/components/views";
import { requirePageManager } from "@/lib/page-guards";

export default async function AdminStatsPage() {
  await requirePageManager();
  return <StatsView basePath="/admin" />;
}
