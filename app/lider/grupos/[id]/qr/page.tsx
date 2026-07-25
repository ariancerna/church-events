import { notFound } from "next/navigation";

import { QrSheet } from "@/components/qr-sheet";
import { prisma } from "@/lib/prisma";
import { requirePageLeader } from "@/lib/page-guards";

export default async function LeaderQrPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageLeader();
  const { id } = await params;

  // Un líder solo puede imprimir los QR de sus propios grupos.
  const group = await prisma.group.findUnique({
    where: { id },
    select: { leaderId: true },
  });
  if (!group || group.leaderId !== user.id) notFound();

  return <QrSheet groupId={id} backHref={`/lider/grupos/${id}`} />;
}
