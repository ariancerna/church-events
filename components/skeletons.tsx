/**
 * Siluetas que se ven mientras llegan los datos. Ocupan más o menos lo mismo
 * que el contenido real para que la página no dé un salto al aparecer.
 */

function Bone({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-lg bg-line ${className}`} />;
}

/** Una pantalla en camino: la cabecera con su título y, debajo, una lista. */
export function PanelSkeleton() {
  return (
    <div role="status" className="flex flex-1 flex-col">
      <span className="sr-only">Cargando…</span>
      <div
        aria-hidden="true"
        className="border-b border-line px-4 pb-6 pt-20 sm:px-8 lg:py-6"
      >
        <div className="wide space-y-4 xl:flex xl:items-center xl:gap-10 xl:space-y-0">
          <div className="space-y-3">
            <Bone className="h-9 w-64 max-w-full" />
            <Bone className="h-4 w-80 max-w-full" />
          </div>
          <div className="flex gap-8">
            <Bone className="h-11 w-20" />
            <Bone className="h-11 w-28" />
            <Bone className="h-11 w-20" />
          </div>
        </div>
      </div>

      <div aria-hidden="true" className="px-4 pt-6 sm:px-8">
        <div className="wide">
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
