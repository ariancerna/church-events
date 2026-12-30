/**
 * Siluetas que se ven mientras llegan los datos. Ocupan más o menos lo mismo
 * que el contenido real para que la página no dé un salto al aparecer.
 */

function Bone({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-lg bg-line ${className}`} />;
}

/** Una pantalla en camino: la portada con su título y la hoja con una lista. */
export function PanelSkeleton() {
  return (
    <div role="status" className="flex flex-1 flex-col">
      <span className="sr-only">Cargando…</span>
      <div aria-hidden="true" className="px-4 pb-8 pt-20 sm:px-8 md:pb-10 md:pt-9">
        <div className="mx-auto max-w-5xl animate-pulse space-y-4">
          <div className="h-10 w-3/5 max-w-sm rounded-xl bg-white/20" />
          <div className="h-4 w-4/5 max-w-md rounded-lg bg-white/15" />
          <div className="flex gap-8 pt-3">
            <div className="h-11 w-20 rounded-xl bg-white/15" />
            <div className="h-11 w-28 rounded-xl bg-white/15" />
            <div className="h-11 w-20 rounded-xl bg-white/15" />
          </div>
        </div>
      </div>

      <div aria-hidden="true" className="sheet">
        <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-8 md:pt-8">
          <Bone className="mb-6 h-12 w-full max-w-md rounded-full" />
          <div className="list">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-4 p-4">
                <Bone className="h-12 w-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Bone className="h-4 w-1/2" />
                  <Bone className="h-3 w-1/3" />
                </div>
                <Bone className="h-6 w-16 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** El hueco de los dos gráficos por grupo, con su misma altura. */
export function ChartsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2" aria-hidden="true">
      {[0, 1].map((i) => (
        <div key={i} className="card p-5">
          <Bone className="mb-4 h-6 w-44" />
          <Bone className="h-72 w-full" />
        </div>
      ))}
    </div>
  );
}
