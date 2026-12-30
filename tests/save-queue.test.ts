import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SaveQueue } from "@/lib/save-queue";

/**
 * La cola que guarda los pagos mientras se escribe. Lo que se juega aquí: que
 * ningún monto se pierda, que uno viejo no pise a uno nuevo y que un fallo
 * nunca se quede callado.
 */

type Patch = { amount?: number; status?: string; name?: string };

/** Un servidor de mentira al que se le contesta a mano, cuando uno quiere. */
function setup() {
  const calls: { key: string; patch: Patch; ok: () => Promise<void>; fail: () => Promise<void> }[] = [];
  const saved: [string, Patch][] = [];
  const failed: [string, Patch][] = [];
  const settle = () => vi.advanceTimersByTimeAsync(0);
  const queue = new SaveQueue<Patch, string>({
    delayMs: 700,
    send: (key, patch) =>
      new Promise((resolve, reject) => {
        calls.push({
          key,
          patch,
          ok: () => (resolve("ok"), settle()).then(() => {}),
          fail: () => (reject(new Error("sin red")), settle()).then(() => {}),
        });
      }),
    onSaved: (key, patch) => saved.push([key, patch]),
    onFailed: (key, patch) => failed.push([key, patch]),
  });
  return { queue, calls, saved, failed };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("cola de guardado", () => {
  it("junta lo que se escribe seguido en un solo envío", async () => {
    const { queue, calls } = setup();
    queue.push("juan", { amount: 8 });
    await vi.advanceTimersByTimeAsync(500);
    queue.push("juan", { amount: 80, status: "PAID" });
    await vi.advanceTimersByTimeAsync(699);
    expect(calls).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls.map((c) => c.patch)).toEqual([{ amount: 80, status: "PAID" }]);
  });

  it("nunca manda dos a la vez de la misma clave: el segundo espera al primero", async () => {
    const { queue, calls, saved } = setup();
    queue.push("juan", { amount: 40 }, { now: true });
    queue.push("juan", { amount: 80 }, { now: true });
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toHaveLength(1);
    await calls[0].ok();
    expect(calls.map((c) => c.patch)).toEqual([{ amount: 40 }, { amount: 80 }]);
    await calls[1].ok();
    expect(saved.map(([, p]) => p.amount)).toEqual([40, 80]);
  });

  it("cada persona va por su lado", () => {
    const { queue, calls } = setup();
    queue.push("juan", { amount: 80 }, { now: true });
    queue.push("ana", { amount: 40 }, { now: true });
    expect(calls.map((c) => c.key)).toEqual(["juan", "ana"]);
  });

  it("avisa del fallo, y al reintentar manda exactamente lo mismo", async () => {
    const { queue, calls, failed, saved } = setup();
    queue.push("juan", { amount: 80, status: "PAID" }, { now: true });
    await calls[0].fail();
    expect(failed).toEqual([["juan", { amount: 80, status: "PAID" }]]);
    expect(queue.isBusy()).toBe(false);
    expect(queue.failures()).toEqual([["juan", { amount: 80, status: "PAID" }]]);
    queue.retry("juan");
    expect(queue.failures()).toEqual([]);
    expect(calls[1].patch).toEqual({ amount: 80, status: "PAID" });
    await calls[1].ok();
    expect(saved).toHaveLength(1);
    queue.retry("juan");
    expect(calls).toHaveLength(2);
  });

  it("si falla con algo más nuevo esperando, el siguiente envío lleva las dos cosas", async () => {
    const { queue, calls, failed } = setup();
    queue.push("juan", { amount: 80 }, { now: true });
    queue.push("juan", { status: "PARTIAL" });
    await calls[0].fail();
    expect(failed).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(700);
    expect(calls[1].patch).toEqual({ amount: 80, status: "PARTIAL" });
  });

  it("tras un fallo, lo siguiente incluye lo no guardado salvo que se pida olvidarlo", async () => {
    const { queue, calls } = setup();
    queue.push("datos", { name: "Juan" }, { now: true });
    await calls[0].fail();
    queue.push("datos", { status: "x" }, { now: true });
    expect(calls[1].patch).toEqual({ name: "Juan", status: "x" });

    queue.push("pago", { amount: 80 }, { now: true });
    await calls[2].fail();
    queue.push("pago", { status: "PARTIAL" }, { now: true, replaceFailed: true });
    expect(calls[3].patch).toEqual({ status: "PARTIAL" });
  });

  it("cancelar olvida lo que no se ha enviado, no lo que ya salió", async () => {
    const { queue, calls, saved } = setup();
    queue.push("juan", { amount: 9 });
    queue.cancel("juan");
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toHaveLength(0);

    queue.push("juan", { amount: 9 }, { now: true });
    queue.cancel("juan");
    await calls[0].ok();
    expect(saved).toHaveLength(1);
  });

  it("al salir de la pantalla se envía todo sin esperar, una sola vez", async () => {
    const { queue, calls } = setup();
    queue.push("juan", { amount: 80 });
    queue.push("ana", { amount: 40 });
    queue.flush();
    expect(calls.map((c) => c.key)).toEqual(["juan", "ana"]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toHaveLength(2);
  });

  it("sabe qué campos siguen sin confirmar", async () => {
    const { queue, calls } = setup();
    expect(queue.holds("juan", "amount")).toBe(false);
    queue.push("juan", { amount: 80 });
    expect(queue.holds("juan", "amount")).toBe(true);
    expect(queue.holds("juan", "status")).toBe(false);
    queue.flush();
    expect(queue.holds("juan", "amount")).toBe(true);
    await calls[0].fail();
    expect(queue.holds("juan", "amount")).toBe(true);
    queue.retry("juan");
    await calls[1].ok();
    expect(queue.holds("juan", "amount")).toBe(false);
  });

  it("idle espera a que no quede nada, ni enviado ni por enviar", async () => {
    const { queue, calls } = setup();
    await queue.idle();
    let done = false;
    queue.push("juan", { amount: 40 }, { now: true });
    queue.push("juan", { amount: 80 });
    void queue.idle().then(() => (done = true));
    await calls[0].ok();
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(700);
    await calls[1].fail();
    expect(done).toBe(true);
  });
});
