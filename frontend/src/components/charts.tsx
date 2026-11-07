import { ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ActivityPoint } from "../api/types";

/** Shared look for every chart: glass tooltip, mono ticks, soft grid. */
const tick = { fontSize: 10.5, fontFamily: "IBM Plex Mono", fill: "var(--ink-faint)" };
const tipStyle = {
  background: "var(--glass-strong)",
  border: "1px solid var(--glass-edge-low)",
  borderRadius: 14,
  color: "var(--ink)",
  boxShadow: "var(--glass-shadow)",
  fontSize: 12.5,
};
const Grid = () => <CartesianGrid strokeDasharray="3 5" stroke="var(--line)" vertical={false} />;

export function ChartCard({
  title,
  sub,
  children,
  height = 210,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
  height?: number;
}) {
  return (
    <div className="card card-pad chart-card">
      <div className="chart-title">{title}</div>
      {sub && <div className="stat-hint" style={{ marginBottom: 8 }}>{sub}</div>}
      <div style={{ height }}>{children}</div>
    </div>
  );
}

export function ActivityChart({ data }: { data: ActivityPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="gLessons" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.55} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="gSubs" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--teal)" stopOpacity={0.5} />
            <stop offset="100%" stopColor="var(--teal)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <Grid />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={false} interval={2} />
        <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} width={30} />
        <Tooltip contentStyle={tipStyle} cursor={{ stroke: "var(--line-strong)" }} />
        <Area type="monotone" dataKey="lessons" name="Lessons" stroke="var(--accent)" strokeWidth={2.4} fill="url(#gLessons)" />
        <Area type="monotone" dataKey="submissions" name="Submissions" stroke="var(--teal)" strokeWidth={2.4} fill="url(#gSubs)" />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function PercentLine({ data, dataKey = "percent", color = "var(--teal)" }: { data: Record<string, unknown>[]; dataKey?: string; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <Grid />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={false} interval={2} />
        <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={tick} tickLine={false} axisLine={false} width={44} unit="%" />
        <Tooltip contentStyle={tipStyle} formatter={(v) => [`${v}%`, "Present"]} />
        <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2.6} dot={{ r: 3, fill: color }} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function SimpleBars({
  data,
  x,
  y,
  color = "var(--accent)",
  unit,
  colors,
}: {
  data: Record<string, unknown>[];
  x: string;
  y: string;
  color?: string;
  unit?: string;
  colors?: string[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
        <Grid />
        <XAxis dataKey={x} tick={tick} tickLine={false} axisLine={false} interval={0} tickFormatter={(v) => (String(v).length > 11 ? `${String(v).slice(0, 10)}…` : String(v))} />
        <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} width={unit ? 44 : 32} unit={unit} />
        <Tooltip contentStyle={tipStyle} cursor={{ fill: "var(--glass-soft)" }} />
        <Bar dataKey={y} fill={color} radius={[9, 9, 0, 0]}>
          {colors && data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Donut({
  data,
  center,
}: {
  data: { name: string; value: number; color: string }[];
  center?: string;
}) {
  return (
    <div style={{ position: "relative", height: "100%" }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={3} stroke="none" cornerRadius={8}>
            {data.map((d) => (
              <Cell key={d.name} fill={d.color} />
            ))}
          </Pie>
          <Tooltip contentStyle={tipStyle} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
      {center && <div className="donut-center">{center}</div>}
    </div>
  );
}
