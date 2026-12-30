"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { ChartsSkeleton } from "@/components/skeletons";
import type { ChartGroup } from "@/lib/types";

/**
 * Recharts pesa unos 100 KB comprimidos. Se descarga aparte, y si esa descarga
 * falla (señal floja en el campamento) solo se pierden los gráficos: el resto
 * de la página sigue funcionando.
 */
const Charts = dynamic(
  () =>
    import("@/components/groups-chart").catch(() => ({ default: ChartsUnavailable })),
  { ssr: false, loading: () => <ChartsSkeleton /> },
);

/** Gráficos por grupo. Se cargan cuando están a punto de verse en pantalla. */
export function GroupsCharts({ groups }: { groups: ChartGroup[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || near) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "400px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);

  if (groups.length === 0) return null;
  return <div ref={ref}>{near ? <Charts groups={groups} /> : <ChartsSkeleton />}</div>;
}

function ChartsUnavailable() {
  return (
    <p className="card p-4 text-sm text-muted">
      No se pudieron cargar los gráficos. Revisa tu conexión y recarga la página;
      los números de arriba están completos.
    </p>
  );
}
