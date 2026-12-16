import { isMoney, METRICS, type MetricKey, showValue, type Value } from "@/modules/analytics/metrics";
import { dayLabel } from "./PeriodBar";

type Point = { day: string; value: Value };

const LEFT = 110;
const WIDTH = 810;
const TOP = 20;
const HEIGHT = 160;

/** The selected days as a solid line and the previous ones dashed, on one scale. A day without a value leaves a gap. */
export function TrendChart({ metric, current, previous }: { metric: MetricKey; current: Point[]; previous: Point[] }) {
  const numbers = [...current, ...previous].flatMap((p) => (typeof p.value === "number" ? [p.value] : []));
  // A flat zero line still gets a readable top: ₹100, or 2 for a count.
  const high = Math.max(isMoney(metric) ? 10_000 : 2, ...numbers);
  const low = Math.min(0, ...numbers);
  const x = (i: number) => (current.length === 1 ? LEFT + WIDTH / 2 : LEFT + (i * WIDTH) / (current.length - 1));
  const y = (value: number) => TOP + HEIGHT - ((value - low) / (high - low)) * HEIGHT;
  const label = METRICS.find((m) => m.key === metric)?.label ?? "";
  const ticks = [...new Set([low, Math.round((low + high) / 2), high])];
  const every = Math.ceil(current.length / 6);

  const series = (points: Point[], name: string, line: string, dot: string) => {
    const path = points.map((p, i) => (typeof p.value === "number" ? `${typeof points[i - 1]?.value === "number" ? "L" : "M"}${x(i)} ${y(p.value)}` : "")).join(" ");
    return (
      <g>
        <path d={path} fill="none" strokeWidth="2" className={line} />
        {points.map((p, i) =>
          typeof p.value === "number" ? (
            <circle key={p.day} cx={x(i)} cy={y(p.value)} r={points.length > 90 ? 1.5 : 4} className={dot}>
              <title>{`${name} · ${dayLabel(p.day)} · ${showValue(metric, p.value)}`}</title>
            </circle>
          ) : null,
        )}
      </g>
    );
  };

  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 940 220" role="img" aria-label={`${label} by day: selected period and previous period. The figures are in the table below.`} className="min-w-150">
        {ticks.map((t) => (
          <g key={t}>
            <path d={`M${LEFT} ${y(t)}h${WIDTH}`} className="stroke-parchment" />
            <text x={LEFT - 10} y={y(t) + 4} textAnchor="end" className="fill-taupe text-xs">
              {showValue(metric, t)}
            </text>
          </g>
        ))}
        {series(previous, "Previous", "stroke-madder [stroke-dasharray:6_6]", "fill-madder")}
        {series(current, "Selected", "stroke-peacock", "fill-peacock")}
        {current.map((p, i) =>
          i % every === 0 ? (
            <text key={p.day} x={x(i)} y={TOP + HEIGHT + 28} textAnchor="middle" className="fill-taupe text-xs">
              {dayLabel(p.day).replace(/ \d{4}$/, "")}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}
