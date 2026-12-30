/**
 * Cola de guardado automático: junta lo que se escribe y lo manda en orden.
 *
 * Cada clave (por ejemplo "el pago de Juan") tiene como mucho UN envío en
 * marcha. Lo que se escriba mientras tanto espera a que termine, así que un
 * envío viejo nunca puede llegar después de uno nuevo y pisarlo.
 *
 * No sabe nada de React ni de integrantes: se prueba sola (ver tests).
 */

export type SaveQueueOptions<Patch, Result> = {
  /** Espera desde la última tecla antes de enviar. */
  delayMs: number;
  send: (key: string, patch: Patch) => Promise<Result>;
  onSending?: (key: string) => void;
  onSaved?: (key: string, patch: Patch, result: Result) => void;
  onFailed?: (key: string, patch: Patch, error: unknown) => void;
};

type Entry<Patch> = {
  /** Escrito y todavía sin enviar. */
  waiting: Patch | null;
  /** Enviado y sin respuesta. */
  sending: Patch | null;
  /** Lo último que el servidor no aceptó o no contestó. */
  failed: Patch | null;
  timer: ReturnType<typeof setTimeout> | null;
};

export class SaveQueue<Patch extends object, Result> {
  private entries = new Map<string, Entry<Patch>>();
  private idleWaiters: (() => void)[] = [];

  constructor(private options: SaveQueueOptions<Patch, Result>) {}

  /**
   * Apunta un cambio. `now` lo envía sin esperar. Si el envío anterior falló,
   * lo que no se guardó va incluido en este; con `replaceFailed` se olvida
   * (cuando ya se le dijo a la persona que ese cambio no valió).
   */
  push(
    key: string,
    patch: Patch,
    { now = false, replaceFailed = false }: { now?: boolean; replaceFailed?: boolean } = {},
  ) {
    const entry = this.entry(key);
    entry.waiting = {
      ...(replaceFailed ? null : entry.failed),
      ...entry.waiting,
      ...patch,
    } as Patch;
    entry.failed = null;

    this.clearTimer(entry);
    if (now) void this.run(key);
    else entry.timer = setTimeout(() => void this.run(key), this.options.delayMs);
  }

  /** Olvida lo escrito que aún no se ha enviado. */
  cancel(key: string) {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.clearTimer(entry);
    entry.waiting = null;
    this.settle();
  }

  /** Vuelve a enviar lo que falló. */
  retry(key: string) {
    const failed = this.entries.get(key)?.failed;
    if (failed) this.push(key, {} as Patch, { now: true });
  }

  /** Olvida por completo una clave (por ejemplo, un integrante eliminado). */
  forget(key: string) {
    this.cancel(key);
    const entry = this.entries.get(key);
    if (entry) entry.failed = null;
  }

  /** Envía ya todo lo que estaba esperando. */
  flush() {
    for (const [key, entry] of this.entries) {
      if (entry.waiting) void this.run(key);
    }
  }

  /** ¿Hay algo escrito que el servidor todavía no ha confirmado? */
  isBusy(): boolean {
    return [...this.entries.values()].some((e) => e.waiting || e.sending);
  }

  /** Lo que falló y nadie ha reintentado. */
  failures(): [key: string, patch: Patch][] {
    return [...this.entries].flatMap(([key, { failed }]) =>
      failed ? [[key, failed] as [string, Patch]] : [],
    );
  }

  /** ¿Sigue sin confirmar este campo en concreto? */
  holds(key: string, field: keyof Patch): boolean {
    const entry = this.entries.get(key);
    if (!entry) return false;
    return [entry.waiting, entry.sending, entry.failed].some(
      (patch) => patch != null && field in patch,
    );
  }

  /** Se cumple cuando no queda nada por enviar ni por contestar. */
  idle(): Promise<void> {
    if (!this.isBusy()) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  private async run(key: string) {
    const entry = this.entry(key);
    this.clearTimer(entry);
    // Si hay un envío en marcha, al terminar él mismo recoge lo que espera.
    if (entry.sending || !entry.waiting) return;

    const patch = entry.waiting;
    entry.waiting = null;
    entry.sending = patch;
    this.options.onSending?.(key);

    try {
      const result = await this.options.send(key, patch);
      entry.sending = null;
      this.options.onSaved?.(key, patch, result);
    } catch (error) {
      entry.sending = null;
      if (entry.waiting) {
        // Ya se escribió algo más nuevo: se manda todo junto en el siguiente.
        entry.waiting = { ...patch, ...(entry.waiting as Patch) };
      } else {
        entry.failed = patch;
        this.options.onFailed?.(key, patch, error);
      }
    }

    if (entry.waiting && !entry.timer) void this.run(key);
    this.settle();
  }

  private entry(key: string): Entry<Patch> {
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { waiting: null, sending: null, failed: null, timer: null };
      this.entries.set(key, entry);
    }
    return entry;
  }

  private clearTimer(entry: Entry<Patch>) {
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = null;
  }

  private settle() {
    if (this.isBusy()) return;
    for (const resolve of this.idleWaiters.splice(0)) resolve();
  }
}
