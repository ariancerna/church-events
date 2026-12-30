import { beforeEach, describe, expect, it, vi } from "vitest";

import { getEventPolls } from "@/lib/data";
import { prisma } from "@/lib/prisma";

import { createGroup, createUser, emptyDatabase } from "./helpers";

/**
 * Las encuestas devuelven, tras cada cambio, la encuesta tal y como quedó. La
 * pantalla se fía de esa respuesta, así que tiene que ser idéntica a la que
 * daría volver a cargar la página del evento.
 */

const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/auth", () => ({
  auth: async () => (session.userId ? { user: { id: session.userId } } : null),
}));

const pollsRoute = await import("@/app/api/polls/route");
const pollRoute = await import("@/app/api/polls/[id]/route");
const votesRoute = await import("@/app/api/polls/[id]/manual-votes/route");

const request = (body: unknown) =>
  new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

let eventId = "";
let groupId = "";

beforeEach(async () => {
  await emptyDatabase();
  session.userId = (await createUser("pastor", "PASTOR")).id;
  eventId = (
    await prisma.event.create({ data: { name: "Campamento", publicCode: "campamento" } })
  ).id;
  groupId = (await createGroup(eventId, "Águilas")).id;
  await createGroup(eventId, "Leones");
});

describe("respuesta de las encuestas", () => {
  it("crear, votar a mano, abrir y editar devuelven lo mismo que recargar", async () => {
    const created = await (
      await pollsRoute.POST(request({ eventId, question: "¿Quién gana el campamento?" }))
    ).json();
    expect([created.poll]).toEqual(await getEventPolls(eventId));
    const id = created.poll.id;

    // Una segunda encuesta, para comprobar que no se mezclan.
    await pollsRoute.POST(request({ eventId, question: "¿Y el año que viene?" }));
    await prisma.vote.create({ data: { pollId: id, groupId, voterToken: "publico-1" } });

    const voted = await (
      await votesRoute.POST(request({ groupId, delta: 1 }), params(id))
    ).json();
    expect(voted.poll).toMatchObject({ id, totalVotes: 2, manualVotes: 1 });

    const opened = await (
      await pollRoute.PATCH(request({ isActive: true, question: "¿Quién ganará?" }), params(id))
    ).json();
    expect(opened.poll).toMatchObject({ isActive: true, question: "¿Quién ganará?", totalVotes: 2 });
    expect((await getEventPolls(eventId)).find((p) => p.id === id)).toEqual(opened.poll);
  });

  it("un líder no puede crear ni tocar encuestas", async () => {
    const poll = await prisma.poll.create({
      data: { eventId, question: "¿Quién gana?", votingCode: "codigo" },
    });
    session.userId = (await createUser("lider", "LEADER")).id;
    expect((await pollsRoute.POST(request({ eventId, question: "¿Quién gana?" }))).status).toBe(403);
    expect((await pollRoute.PATCH(request({ isActive: true }), params(poll.id))).status).toBe(403);
    expect((await votesRoute.POST(request({ groupId, delta: 1 }), params(poll.id))).status).toBe(403);
  });
});
