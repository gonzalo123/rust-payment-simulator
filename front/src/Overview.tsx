import { Euro, ArrowLeftRight, CircleCheck, Zap, Clock3 } from "lucide-react";
import { type Sample, fmt, money, time } from "./model";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
const colors = ["#6155ef", "#19b99b", "#ffad50"];
export function Overview({ series }: { series: Sample[] }) {
  const sum = (key: keyof Sample) => series.reduce((s, p) => s + p[key], 0);
  const total = sum("total"),
    latest = series.at(-1)!;
  const methods = [
    sum("card"),
    sum("wallet"),
    total - sum("card") - sum("wallet"),
  ];
  const percent = (n: number) => ((n * 100) / total).toFixed(1) + "%";
  const metrics = [
    {
      title: "Payment volume",
      value: money(sum("volume")),
      icon: Euro,
      color: "#6254ee",
      key: "volume",
    },
    {
      title: "Transactions",
      value: fmt(total),
      icon: ArrowLeftRight,
      color: "#3687eb",
      key: "total",
    },
    {
      title: "Approval rate",
      value: percent(sum("approved")),
      icon: CircleCheck,
      color: "#0bb28d",
      key: "ratio",
    },
    {
      title: "Payments / sec",
      value: fmt(latest.total),
      icon: Zap,
      color: "#f39828",
      key: "total",
    },
  ];
  const points = Array.from({ length: 60 }, (_, i) => {
    const tick = latest.tick - 59 + i;
    const p = series.find((s) => s.tick === tick);
    return {
      tick,
      total: p?.total ?? 0,
      volume: p?.volume ?? 0,
      ratio: p ? p.approved / p.total : null,
    };
  });
  return (
    <>
      <section className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {metrics.map(({ title, value, icon: Icon, color, key }) => (
          <article key={title} className="metric">
            <div className="flex items-center gap-2">
              <span
                className="badge"
                style={{ background: color + "16", color }}
              >
                <Icon size={16} />
              </span>
              {title}
            </div>
            <strong>{value}</strong>
            <div className="spark">
              <ResponsiveContainer>
                <AreaChart data={points.slice(-20)}>
                  <YAxis hide domain={["dataMin", "dataMax"]} />
                  <Area
                    type="monotone"
                    dataKey={key}
                    isAnimationActive={false}
                    stroke={color}
                    fill={color}
                    fillOpacity={0.09}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </article>
        ))}
      </section>
      <section className="grid gap-4 lg:grid-cols-[1.9fr_1fr]">
        <article>
          <div className="flex justify-between items-center mb-6">
            <h2>Payment activity</h2>
            <span className="muted flex items-center gap-2">
              <Clock3 size={14} />
              Last 60 seconds
            </span>
          </div>
          <div className="h-52">
            <ResponsiveContainer>
              <AreaChart
                data={points}
                margin={{ top: 6, right: 24, left: -20, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="wash" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#6559f7" stopOpacity=".26" />
                    <stop offset="100%" stopColor="#6559f7" stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="4 4"
                  stroke="#e6e9f2"
                />
                <XAxis
                  dataKey="tick"
                  tickFormatter={time}
                  ticks={[0, 12, 24, 36, 48, 59].map((i) => points[i].tick)}
                  axisLine={false}
                  tickLine={false}
                  tickMargin={10}
                  minTickGap={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip labelFormatter={(v) => time(Number(v))} />
                <Area
                  type="monotone"
                  name="Payments / sec"
                  dataKey="total"
                  isAnimationActive={false}
                  stroke={colors[0]}
                  strokeWidth={2.5}
                  fill="url(#wash)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article>
          <h2>Payment methods</h2>
          <div
            className="donut"
            style={{
              background:
                "conic-gradient(" +
                colors[0] +
                " " +
                percent(methods[0]) +
                ", white 0 calc(" +
                percent(methods[0]) +
                " + 2deg), " +
                colors[1] +
                " 0 " +
                percent(total - methods[2]) +
                ",white 0 calc(" +
                percent(total - methods[2]) +
                " + 2deg)," +
                colors[2] +
                " 0 358deg,white 0)",
            }}
          >
            <div>
              <b>{fmt(total)}</b>
              <span className="muted">Payments</span>
            </div>
          </div>
          {["Card", "Wallet", "Transfer"].map((m, i) => (
            <div className="flex items-center gap-2 mt-2 text-sm" key={m}>
              <i style={{ background: colors[i] }} />
              {m}
              <span className="ml-auto muted">{fmt(methods[i])}</span>
              <b className="w-14 text-right">{percent(methods[i])}</b>
            </div>
          ))}
        </article>
      </section>
    </>
  );
}
