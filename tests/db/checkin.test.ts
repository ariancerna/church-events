import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";

import { createGroup, createUser, emptyDatabase } from "./helpers";

/** Marcar la llegada: quién puede y qué devuelve. */

const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/auth", () => ({
  auth: async () => (session.userId ? { user: { id: session.userId } } : null),
}));

const checkInRoute = await import("@/app/api/checkin/route");

const checkIn = (body: unknown) =>
  checkInRoute.POST(
    new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }),
  );

let juan = "";
let users: Record<"pastor" | "leader" | "stranger", string>;

beforeEach(async () => {
  await emptyDatabase();
  users = {
    pastor: (await createUser("pastor", "PASTOR")).id,
    leader: (await createUser("lider", "LEADER")).id,
    stranger: (await createUser("otro-lider", "LEADER")).id,
  };
  const event = await prisma.event.create({
    data: { name: "Campamento", feeAmount: 80, publicCode: "campamento" },
  });
  const group = await createGroup(
    event.id,
    "Águilas",
    [{ name: "Ana" }, { name: "Juan" }],
    users.leader,
  );
  juan = group.members[1].id;
});

describe("llegada al evento", () => {
  it.each(["pastor", "leader"] as const)("%s la marca y recibe los totales", async (who) => {
    session.userId = users[who];
    const data = await (await checkIn({ memberId: juan, checkedIn: true })).json();
    expect(data).toMatchObject({
      wasAlreadyCheckedIn: false,
      member: { id: juan, name: "Juan", checkedIn: true },
      stats: { checkedIn: 1, totalMembers: 2 },
    });
    // El código del QR es secreto: no viaja al navegador.
    expect(data.member).not.toHaveProperty("qrToken");
  });

  it("escanear dos veces el mismo QR avisa de que ya había llegado", async () => {
    session.userId = users.leader;
    const { qrToken } = await prisma.member.findUniqueOrThrow({ where: { id: juan } });
    await checkIn({ qrToken, checkedIn: true });
    const data = await (await checkIn({ qrToken, checkedIn: true })).json();
    expect(data).toMatchObject({ wasAlreadyCheckedIn: true, stats: { checkedIn: 1 } });
  });

  it("un líder ajeno no puede, ni con el QR correcto", async () => {
    session.userId = users.stranger;
    const { qrToken } = await prisma.member.findUniqueOrThrow({ where: { id: juan } });
    expect((await checkIn({ qrToken, checkedIn: true })).status).toBe(403);
    expect((await prisma.member.findUniqueOrThrow({ where: { id: juan } })).checkedIn).toBe(false);
  });
});
