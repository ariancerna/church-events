import { QrSheet } from "@/components/qr-sheet";
import { requirePageManager } from "@/lib/page-guards";

export default async function AdminQrPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageManager();
  const { id } = await params;
  return <QrSheet groupId={id} backHref={`/admin/grupos/${id}`} />;
}
