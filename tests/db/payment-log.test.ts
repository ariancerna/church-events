import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";

import { createGroup, createUser, emptyDatabase } from "./helpers";

/**
 * La bitácora de pagos con las rutas de verdad y un Postgres de verdad: quién
 * pagó qué se guarda en la misma transacción que el cambio, y no hay forma de
 * quitar un pago —ni borrando el evento entero— sin que quede escrito.
 */

const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/auth", () => ({
  auth: async () => (session.userId ? { user: { id: session.userId } } : null),
}));

const memberRoute = await import("@/app/api/members/[id]/route");
const groupRoute = await import("@/app/api/groups/[id]/route");
const eventRoute = await import("@/app/api/events/[id]/route");

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const request = (method: string, body?: unknown) =>
  new Request("http://localhost/api", { method, body: JSON.stringify(body) });

const patchMember = (id: string, body: unknown) =>
  memberRoute.PATCH(request("PATCH", body), params(id));

let eventId = "";
let groupId = "";
let otherGroupId = "";
let juan = "";
let users: Record<"admin" | "pastor" | "leader" | "stranger", string>;

beforeEach(async () => {
  await emptyDatabase();
  users = {
    admin: (await createUser("admin", "ADMIN")).id,
    pastor: (await createUser("pastor", "PASTOR")).id,
    leader: (await createUser("lider", "LEADER")).id,
    stranger: (await createUser("otro-lider", "LEADER")).id,
  };
  const event = await prisma.event.create({
    data: { name: "Campamento", feeAmount: 80, publicCode: "campamento" },
  });
  eventId = event.id;
  const group = await createGroup(
    eventId,
    "Águilas",
    [{ name: "Ana", paymentStatus: "PARTIAL", amountPaid: 40 }, { name: "Juan" }],
    users.leader,
  );
  groupId = group.id;
  juan = group.members[1].id;
  otherGroupId = (
    await createGroup(eventId, "Leones", [
      { name: "Luis", paymentStatus: "PAID", amountPaid: 80, checkedIn: true },
    ])
  ).id;
  session.userId = users.admin;
});

const logs = () => prisma.paymentLog.findMany({ orderBy: [{ createdAt: "asc" }, { memberName: "asc" }] });

describe("cambiar un pago", () => {
  it("guarda el pago con su línea y devuelve lo que quedó en la base", async () => {
    session.userId = users.leader;
    const response = await patchMember(juan, { amountPaid: 80, paymentStatus: "PAID" });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.member).toMatchObject({ id: juan, amountPaid: 80, paymentStatus: "PAID" });
    expect(data.member).not.toHaveProperty("qrToken");
    expect(data.stats).toMatchObject({
      totalMembers: 2, paid: 1, partial: 1, unpaid: 0, collected: 120, expected: 160, pending: 40,
    });

    const [log, ...rest] = await logs();
    expect(rest).toHaveLength(0);
    expect(log).toMatchObject({
      action: "UPDATE", actorUsername: "lider", memberName: "Juan", groupName: "Águilas",
      previousStatus: "UNPAID", newStatus: "PAID",
    });
    expect([Number(log.previousAmount), Number(log.newAmount)]).toEqual([0, 80]);
  });

  it("cambiar el teléfono o repetir el mismo monto no ensucia la bitácora", async () => {
    await patchMember(juan, { phone: "987654321", notes: "Alergia al maní" });
    await patchMember(juan, { amountPaid: 0, paymentStatus: "UNPAID" });
    expect(await logs()).toHaveLength(0);
  });

  it("diez cambios a la vez forman una cadena: cada uno parte de donde quedó el anterior", async () => {
    const amounts = Array.from({ length: 10 }, (_, i) => (i + 1) * 5);
    const responses = await Promise.all(
      amounts.map((amountPaid) => patchMember(juan, { amountPaid })),
    );
    expect(responses.map((r) => r.status)).toEqual(amounts.map(() => 200));

    const byPrevious = new Map(
      (await logs()).map((l) => [Number(l.previousAmount), Number(l.newAmount)]),
    );
    // Si dos hubieran leído el mismo "antes", aquí habría menos de diez.
    expect(byPrevious.size).toBe(10);
    let amount = 0;
    for (let i = 0; i < 10; i++) amount = byPrevious.get(amount) ?? NaN;
    const saved = await prisma.member.findUniqueOrThrow({ where: { id: juan } });
    expect(amount).toBe(Number(saved.amountPaid));
  });

  it("si la bitácora no se puede escribir, el pago tampoco se guarda", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    await prisma.$executeRaw`ALTER TABLE "PaymentLog" ADD CONSTRAINT "prueba_falla" CHECK (false) NOT VALID`;
    try {
      const response = await patchMember(juan, { amountPaid: 80 });
      expect(response.status).toBe(500);
    } finally {
      await prisma.$executeRaw`ALTER TABLE "PaymentLog" DROP CONSTRAINT "prueba_falla"`;
    }
    const saved = await prisma.member.findUniqueOrThrow({ where: { id: juan } });
    expect(Number(saved.amountPaid)).toBe(0);
  });

  it.each(["pastor", "stranger"] as const)("%s no puede cambiar pagos de este grupo", async (who) => {
    session.userId = users[who];
    expect((await patchMember(juan, { amountPaid: 80 })).status).toBe(403);
    expect((await memberRoute.DELETE(request("DELETE"), params(juan))).status).toBe(403);
    expect(await logs()).toHaveLength(0);
  });
});

describe("borrar", () => {
  it("un integrante deja su línea y devuelve los totales sin esa persona", async () => {
    const response = await memberRoute.DELETE(request("DELETE"), params(juan));
    expect((await response.json()).stats).toMatchObject({ totalMembers: 1, collected: 40 });
    expect(await logs()).toMatchObject([{ action: "DELETE", memberName: "Juan", memberId: null }]);
  });

  it("un grupo deja una línea por integrante y no toca al otro grupo", async () => {
    const response = await groupRoute.DELETE(request("DELETE"), params(groupId));
    expect(response.status).toBe(200);

    const lines = await logs();
    expect(lines.map((l) => [l.action, l.memberName, l.groupName, Number(l.previousAmount), l.newAmount])).toEqual([
      ["DELETE", "Ana", "Águilas", 40, null],
      ["DELETE", "Juan", "Águilas", 0, null],
    ]);
    expect(await prisma.member.count()).toBe(1);
    expect(await prisma.group.findUnique({ where: { id: otherGroupId } })).not.toBeNull();
  });

  it("un evento deja una línea por cada integrante de todos sus grupos", async () => {
    expect((await eventRoute.DELETE(request("DELETE"), params(eventId))).status).toBe(200);
    const lines = await logs();
    expect(lines.map((l) => l.memberName).sort()).toEqual(["Ana", "Juan", "Luis"]);
    expect(lines.every((l) => l.eventName === "Campamento" && l.actorUsername === "admin")).toBe(true);
    expect(await prisma.event.count()).toBe(0);
  });

  it.each(["pastor", "leader"] as const)("%s no puede borrar ni grupos ni eventos", async (who) => {
    session.userId = users[who];
    expect((await groupRoute.DELETE(request("DELETE"), params(groupId))).status).toBe(403);
    expect((await eventRoute.DELETE(request("DELETE"), params(eventId))).status).toBe(403);
    expect(await prisma.member.count()).toBe(3);
    expect(await logs()).toHaveLength(0);
  });

  it("un pago que llega mientras se borra el grupo no se pierde sin rastro", async () => {
    const [payment, removal] = await Promise.all([
      patchMember(juan, { amountPaid: 80 }),
      groupRoute.DELETE(request("DELETE"), params(groupId)),
    ]);
    expect(removal.status).toBe(200);
    const deletion = (await logs()).find((l) => l.action === "DELETE" && l.memberName === "Juan");
    // O el pago entró antes y el borrado lo registra con 80, o llegó tarde y falló.
    expect(Number(deletion?.previousAmount)).toBe(payment.status === 200 ? 80 : 0);
  });
});
