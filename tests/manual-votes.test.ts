import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";

/**
 * Votos que el admin o el pastor registra a mano en una encuesta.
 *
 * Lo que de verdad importa aquí es lo que NO puede pasar: que un líder los
 * toque, que se sumen votos de un grupo que no participa en esa votación, y
 * sobre todo que al quitar votos se borre alguno del público. Esa última es la
 * única operación de la app que borra votos, así que se prueba a conciencia.
 *
 * La sesión y Prisma están simulados: no hace falta base de datos.
 */

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));

const prisma = {
  user: { findUnique: vi.fn() },
  poll: { findUnique: vi.fn(), findMany: vi.fn() },
  group: { findUnique: vi.fn(), findMany: vi.fn() },
  vote: { findMany: vi.fn(), createMany: vi.fn(), deleteMany: vi.fn() },
};
vi.mock("@/lib/prisma", () => ({ prisma }));

const { POST } = await import("@/app/api/polls/[id]/manual-votes/route");

// --- Datos de prueba --------------------------------------------------------

const ADMIN = { id: "u-admin", username: "admin", name: "Admin", role: "ADMIN" as Role };
const PASTOR = { id: "u-pastor", username: "pastor", name: "Pastor", role: "PASTOR" as Role };
const LEADER = { id: "u-lider", username: "lider", name: "Ana", role: "LEADER" as Role };

const POLL = { id: "p1", eventId: "e1" };
const GROUP = { id: "g1", eventId: "e1", name: "Águilas" };
/** Grupo real, pero de otro evento: no participa en esta votación. */
const OTHER_EVENT_GROUP = { id: "g9", eventId: "e2", name: "Ajenos" };

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/polls/p1/manual-votes", {
      method: "POST",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "p1" }) },
  );
}

/** Los `n` votos manuales que ya tenía el grupo, del más nuevo al más viejo. */
function manualVotes(n: number) {
  return Array.from({ length: n }, (_, i) => ({ id: `manual-${i}` }));
}

/** Los guards releen el rol de la base en cada petición (ver lib/session.ts). */
const USERS = Object.fromEntries(
  [ADMIN, PASTOR, LEADER].map((u) => [u.id, { ...u, active: true }]),
);

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: ADMIN });
  prisma.user.findUnique.mockImplementation(
    ({ where }: { where: { id: string } }) => USERS[where.id] ?? null,
  );
  prisma.poll.findUnique.mockResolvedValue(POLL);
  prisma.group.findUnique.mockResolvedValue(GROUP);
  prisma.vote.findMany.mockResolvedValue([]);
  // La respuesta lleva la encuesta al día; su contenido se prueba en tests/db.
  prisma.poll.findMany.mockResolvedValue([]);
  prisma.group.findMany.mockResolvedValue([]);
});

describe("quién puede registrar votos a mano", () => {
  it("el admin puede", async () => {
    const response = await post({ groupId: "g1", delta: 1 });
    expect(response.status).toBe(200);
  });

  it("el pastor también (misma excepción que gestionar encuestas)", async () => {
    auth.mockResolvedValue({ user: PASTOR });
    const response = await post({ groupId: "g1", delta: 1 });
    expect(response.status).toBe(200);
  });

  it("el líder no, aunque llame a la API directamente", async () => {
    auth.mockResolvedValue({ user: LEADER });
    const response = await post({ groupId: "g1", delta: 1 });
    expect(response.status).toBe(403);
    expect(prisma.vote.createMany).not.toHaveBeenCalled();
  });

  it("sin sesión, 401", async () => {
    auth.mockResolvedValue(null);
    const response = await post({ groupId: "g1", delta: 1 });
    expect(response.status).toBe(401);
    expect(prisma.vote.createMany).not.toHaveBeenCalled();
  });
});

describe("sumar votos", () => {
  it("crea tantos votos como diga el delta, marcados y con autor", async () => {
    await post({ groupId: "g1", delta: 3 });

    const { data } = prisma.vote.createMany.mock.calls[0][0];
    expect(data).toHaveLength(3);
    for (const vote of data) {
      expect(vote).toMatchObject({
        pollId: "p1",
        groupId: "g1",
        isManual: true,
        addedById: "u-admin",
        addedByName: "Admin",
      });
    }
  });

  it("cada voto lleva su propio token, para no chocar con el unique", async () => {
    await post({ groupId: "g1", delta: 5 });

    const { data } = prisma.vote.createMany.mock.calls[0][0];
    const tokens = data.map((v: { voterToken: string }) => v.voterToken);
    expect(new Set(tokens).size).toBe(5);
    for (const token of tokens) expect(token.startsWith("manual:")).toBe(true);
  });

  it("no se pueden sumar votos a un grupo de otro evento", async () => {
    prisma.group.findUnique.mockResolvedValue(OTHER_EVENT_GROUP);
    const response = await post({ groupId: "g9", delta: 1 });
    expect(response.status).toBe(400);
    expect(prisma.vote.createMany).not.toHaveBeenCalled();
  });

  it("ni a un grupo que no existe", async () => {
    prisma.group.findUnique.mockResolvedValue(null);
    const response = await post({ groupId: "fantasma", delta: 1 });
    expect(response.status).toBe(400);
    expect(prisma.vote.createMany).not.toHaveBeenCalled();
  });

  it("si la encuesta no existe, 404", async () => {
    prisma.poll.findUnique.mockResolvedValue(null);
    const response = await post({ groupId: "g1", delta: 1 });
    expect(response.status).toBe(404);
  });

  it("hay un tope por grupo para atajar el error de dedo", async () => {
    prisma.vote.findMany.mockResolvedValue(manualVotes(499));

    expect((await post({ groupId: "g1", delta: 1 })).status).toBe(200);

    prisma.vote.createMany.mockClear();
    const response = await post({ groupId: "g1", delta: 2 });
    expect(response.status).toBe(400);
    expect(prisma.vote.createMany).not.toHaveBeenCalled();
  });

  it("un delta de 0 se rechaza en la validación", async () => {
    const response = await post({ groupId: "g1", delta: 0 });
    expect(response.status).toBe(400);
    expect(prisma.vote.createMany).not.toHaveBeenCalled();
  });
});

describe("quitar votos", () => {
  it("solo mira los votos manuales de ese grupo en esa encuesta", async () => {
    prisma.vote.findMany.mockResolvedValue(manualVotes(2));
    await post({ groupId: "g1", delta: -1 });

    expect(prisma.vote.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { pollId: "p1", groupId: "g1", isManual: true },
      }),
    );
  });

  it("borra por id, empezando por el último registrado", async () => {
    prisma.vote.findMany.mockResolvedValue(manualVotes(4));
    await post({ groupId: "g1", delta: -2 });

    expect(prisma.vote.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["manual-0", "manual-1"] } },
    });
  });

  it("nunca borra más de los que hay a mano, aunque se pida de más", async () => {
    prisma.vote.findMany.mockResolvedValue(manualVotes(2));
    await post({ groupId: "g1", delta: -50 });

    expect(prisma.vote.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["manual-0", "manual-1"] } },
    });
  });

  it("si el grupo solo tiene votos del público, no borra nada", async () => {
    prisma.vote.findMany.mockResolvedValue([]);
    const response = await post({ groupId: "g1", delta: -1 });

    expect(response.status).toBe(400);
    expect(prisma.vote.deleteMany).not.toHaveBeenCalled();
  });
});
