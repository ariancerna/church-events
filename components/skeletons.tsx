/**
 * Siluetas que se ven mientras llegan los datos. Ocupan más o menos lo mismo
 * que el contenido real para que la página no dé un salto al aparecer.
 */

function Bone({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-lg bg-line ${className}`} />;
}

/** Pantalla de carga de los paneles: cabecera, totales y tarjetas. */
export function PanelSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Cargando…</span>
      <div aria-hidden="true">
        <div className="mb-6 space-y-2">
          <Bone className="h-8 w-48" />
          <Bone className="h-4 w-full max-w-md" />
        </div>

        <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card space-y-2 p-4">
              <Bone className="h-3 w-20" />
              <Bone className="h-7 w-14" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card space-y-4 p-5">
              <div className="space-y-2">
                <Bone className="h-5 w-2/3" />
                <Bone className="h-4 w-1/3" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Bone className="h-10" />
                <Bone className="h-10" />
                <Bone className="h-10" />
              </div>
              <Bone className="h-2 w-full" />
            </div>
          ))}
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
        <div key={i} className="card p-4">
          <Bone className="mb-4 h-6 w-44" />
          <Bone className="h-72 w-full" />
        </div>
      ))}
    </div>
  );
}
