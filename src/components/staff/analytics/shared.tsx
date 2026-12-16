import Link from "next/link";
import { cn } from "@/lib/cn";
import { change, METRICS, type MetricKey, showValue, type Values } from "@/modules/analytics/metrics";
import { Panel } from "../ui";

export const ANALYTICS_PATH = "/internal/analytics";

const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });

export function ReportFooter({ refreshedAt }: { refreshedAt: Date }) {
  return <p className="type-label mt-6 text-muted">Payments, refunds and delivery are simulated · Last refreshed {time.format(refreshedAt)} IST</p>;
}

type CardsProps = {
  keys?: MetricKey[];
  totals: Values;
  previousTotals: Values;
  /** The dates, as the start of an address: "?days=7" or empty. Null when the person may not open details. */
  detailQuery: string | null;
};

/** Headline figures with the change against the previous period. */
export function MetricCards({ keys, totals, previousTotals, detailQuery }: CardsProps) {
  const shown = keys ? METRICS.filter((m) => keys.includes(m.key)) : METRICS;
  return (
    <ul className={cn("my-4 grid gap-4 sm:grid-cols-2", shown.length === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
      {shown.map((m) => {
        const body = (
          <>
            <span className="type-label block text-muted">{m.label}</span>
            <span className="type-section block tabular-nums text-peacock">{showValue(m.key, totals[m.key])}</span>
            <span className="type-label block text-muted">{change(m.key, totals[m.key], previousTotals[m.key])}</span>
          </>
        );
        const box = "block h-full rounded-panel border border-parchment bg-ivory p-5";
        return (
          <li key={m.key}>
            {detailQuery === null ? (
              <div className={box}>{body}</div>
            ) : (
              <Link href={`${ANALYTICS_PATH}/${m.key}${detailQuery}`} className={cn(box, "no-underline hover:bg-sage")}>
                {body}
                <span className="sr-only">Open daily figures</span>
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Bars({ title, rows, empty }: { title: string; rows: { label: string; count: number }[] | null; empty: string }) {
  const max = Math.max(1, ...(rows ?? []).map((r) => r.count));
  return (
    <Panel>
      <h2 className="type-section px-5 pt-4 text-peacock">{title}</h2>
      {rows === null ? (
        <p className="type-body p-5">Unavailable. Use Refresh to try again.</p>
      ) : rows.every((r) => r.count === 0) ? (
        <p className="type-body p-5">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-3 p-5">
          {rows.map((r) => (
            <li key={r.label} className="type-label">
              <span className="flex justify-between gap-3">
                <span>{r.label}</span>
                <span className="font-semibold tabular-nums">{r.count.toLocaleString("en-IN")}</span>
              </span>
              <span aria-hidden="true" className="mt-1 block h-2 rounded-full bg-sage">
                <span className="block h-2 rounded-full bg-peacock" style={{ width: `${(r.count / max) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
