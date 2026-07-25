import { QrSheet } from "@/components/qr-sheet";
import { requirePageGlobalViewer } from "@/lib/page-guards";

export default async function PastorQrPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageGlobalViewer();
  const { id } = await params;
  return <QrSheet groupId={id} backHref={`/pastor/grupos/${id}`} />;
}
