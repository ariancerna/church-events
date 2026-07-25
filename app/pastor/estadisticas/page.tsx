import { StatsView } from "@/components/views";
import { requirePageGlobalViewer } from "@/lib/page-guards";

export default async function PastorStatsPage() {
  await requirePageGlobalViewer();
  return <StatsView basePath="/pastor" />;
}
