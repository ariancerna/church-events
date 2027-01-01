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
const publicRoute = await import("@/app/api/votar/[votingCode]/route");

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

  it("el marcador público se comparte unos segundos; los votos y los errores, no", async () => {
    await prisma.poll.create({
      data: { eventId, question: "¿Quién gana?", votingCode: "abierta", isActive: true },
    });
    const code = (votingCode: string) => ({ params: Promise.resolve({ votingCode }) });

    const voted = await publicRoute.POST(
      request({ groupId, voterToken: "navegador-de-ana" }),
      code("abierta"),
    );
    expect(voted.headers.get("cache-control")).toBeNull();
    const afterVoting = await voted.json();
    expect(afterVoting).toMatchObject({ totalVotes: 1, myGroupId: groupId });

    const board = await publicRoute.GET(request({}), code("abierta"));
    expect(board.headers.get("cache-control")).toBe("public, max-age=0, s-maxage=2");
    // Lo comparte todo el mundo: no puede llevar nada de quien votó.
    const shared = await board.json();
    expect(Object.keys(shared).sort()).toEqual(
      ["eventName", "isActive", "options", "question", "totalVotes"],
    );
    expect(shared.options).toEqual(afterVoting.options);

    const missing = await publicRoute.GET(request({}), code("no-existe"));
    expect(missing.status).toBe(404);
    expect(missing.headers.get("cache-control")).toBeNull();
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
