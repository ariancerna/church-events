import type { PaymentStatus, Role } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { newToken } from "@/lib/tokens";

export async function emptyDatabase() {
  await prisma.paymentLog.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
}

export function createUser(username: string, role: Role) {
  return prisma.user.create({
    data: { name: username, username, role, password: "sin-uso" },
  });
}

type NewMember = {
  name: string;
  paymentStatus?: PaymentStatus;
  amountPaid?: number;
  checkedIn?: boolean;
};

export function createGroup(
  eventId: string,
  name: string,
  members: NewMember[] = [],
  leaderId: string | null = null,
) {
  return prisma.group.create({
    data: {
      name,
      eventId,
      leaderId,
      uploadCode: newToken(),
      members: { create: members.map((m) => ({ ...m, qrToken: newToken() })) },
    },
    include: { members: { orderBy: { name: "asc" } } },
  });
}
