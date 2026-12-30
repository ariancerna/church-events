import { notFound } from "next/navigation";

import { GroupDetailView } from "@/components/views/group-detail-view";
import { prisma } from "@/lib/prisma";
import { requirePageLeader } from "@/lib/page-guards";

export default async function LeaderGroupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageLeader();
  const { id } = await params;

  // Comprobación de propiedad: si el grupo no es suyo, para él no existe.
  const group = await prisma.group.findUnique({
    where: { id },
    select: { leaderId: true },
  });
  if (!group || group.leaderId !== user.id) notFound();

  return (
    <GroupDetailView
      groupId={id}
      backHref="/lider"
      backLabel="Mis grupos"
      qrSheetHref={`/lider/grupos/${id}/qr`}
      canEditMembers
      canEditMission
      canCheckIn
    />
  );
}
