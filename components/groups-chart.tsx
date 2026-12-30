"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatCurrency } from "@/lib/format";
import type { ChartGroup } from "@/lib/types";

// Colores fijos con suficiente contraste en las dos tonalidades.
const COLORS = {
  paid: "#10b981",
  partial: "#f59e0b",
  unpaid: "#ef4444",
  money: "var(--accent)",
};

const AXIS = { fill: "var(--muted)", fontSize: 12 };

/**
 * Los dos gráficos por grupo. No lo importes directamente: arrastra Recharts,
 * que pesa más que el resto de la página junta. Usa `GroupsCharts` de
 * components/groups-charts.tsx, que lo carga solo cuando hace falta.
 */
export default function GroupsChart({ groups }: { groups: ChartGroup[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <GroupsPaymentChart groups={groups} />
      <GroupsMoneyChart groups={groups} />
    </div>
  );
}

/** Barras apiladas: cuántos integrantes pagaron / parcial / no pagaron por grupo. */
function GroupsPaymentChart({ groups }: { groups: ChartGroup[] }) {
  const data = groups.map((g) => ({
    name: g.name,
    Pagado: g.paid,
    Parcial: g.partial,
    "Sin pagar": g.unpaid,
  }));

  if (data.length === 0) return null;

  return (
    <div className="card p-5">
      <h3 className="mb-4 text-lg font-bold">Integrantes por grupo</h3>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis
              dataKey="name"
              tick={AXIS}
              tickLine={false}
              axisLine={{ stroke: "var(--line)" }}
              interval={0}
              angle={data.length > 4 ? -25 : 0}
              textAnchor={data.length > 4 ? "end" : "middle"}
              height={data.length > 4 ? 60 : 30}
            />
            <YAxis
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: "var(--surface-2)" }}
              content={<ChartTooltip />}
            />
            <Legend
              wrapperStyle={{ fontSize: 12 }}
              // Por defecto escribe cada nombre del color de su barra, y el
              // ámbar sobre blanco no se lee.
              formatter={(name: string) => <span className="text-muted">{name}</span>}
            />
            <Bar dataKey="Pagado" stackId="a" fill={COLORS.paid} radius={[0, 0, 0, 0]} />
            <Bar dataKey="Parcial" stackId="a" fill={COLORS.partial} />
            <Bar
              dataKey="Sin pagar"
              stackId="a"
              fill={COLORS.unpaid}
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Barras de dinero recaudado por grupo. */
function GroupsMoneyChart({ groups }: { groups: ChartGroup[] }) {
  const data = groups.map((g) => ({
    name: g.name,
    Recaudado: g.collected,
  }));

  if (data.length === 0) return null;

  return (
    <div className="card p-5">
      <h3 className="mb-4 text-lg font-bold">Recaudado por grupo</h3>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis
              dataKey="name"
              tick={AXIS}
              tickLine={false}
              axisLine={{ stroke: "var(--line)" }}
              interval={0}
              angle={data.length > 4 ? -25 : 0}
              textAnchor={data.length > 4 ? "end" : "middle"}
              height={data.length > 4 ? 60 : 30}
            />
            <YAxis
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              width={70}
              tickFormatter={(v: number) => `S/ ${v}`}
            />
            <Tooltip
              cursor={{ fill: "var(--surface-2)" }}
              content={<ChartTooltip money />}
            />
            <Bar dataKey="Recaudado" radius={[4, 4, 0, 0]}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={COLORS.money} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

type TooltipPayload = { name?: string; value?: number | string; color?: string };

function ChartTooltip({
  active,
  payload,
  label,
  money = false,
}: {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: string;
  money?: boolean;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="mb-1 font-semibold">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="flex items-center gap-2 text-muted">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: entry.color }}
            aria-hidden="true"
          />
          {entry.name}:{" "}
          <strong className="text-fg tabular-nums">
            {money ? formatCurrency(Number(entry.value)) : entry.value}
          </strong>
        </p>
      ))}
    </div>
  );
}
