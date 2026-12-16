import Link from "next/link";
import { cn } from "@/lib/cn";
import { METRICS, type MetricKey } from "@/modules/analytics/metrics";
import { periodParams } from "@/modules/analytics/period";
import type { Overview } from "@/modules/analytics/service";
import { Alert, PageHeading, Panel } from "../ui";
import { DailyTable } from "./DailyTable";
import { PeriodBar } from "./PeriodBar";
import { RefreshButton } from "./RefreshButton";
import { ANALYTICS_PATH, Bars, MetricCards, ReportFooter } from "./shared";
import { TrendChart } from "./TrendChart";

export function OverviewView({ report, trend, today, canDrill }: { report: Overview; trend: MetricKey; today: string; canDrill: boolean }) {
  const params = periodParams(report.period);
  const query = (extra: Record<string, string> = {}) => {
    const text = new URLSearchParams({ ...params, ...extra }).toString();
    return text ? `?${text}` : "";
  };
  const unavailable = Object.values(report.totals).includes("unavailable");

  return (
    <>
      <PageHeading title="Overview" action={<RefreshButton />} />
      <PeriodBar path={ANALYTICS_PATH} period={report.period} today={today} />
      {unavailable ? <Alert>Some figures could not be read. They are marked Unavailable, not zero. Use Refresh to try again.</Alert> : null}

      <MetricCards totals={report.totals} previousTotals={report.previousTotals} detailQuery={canDrill ? query() : null} />

      <Panel>
        <div className="flex flex-col gap-3 p-5">
          <h2 className="type-section text-peacock">Daily trend</h2>
          <nav aria-label="Trend figure" className="flex flex-wrap gap-2">
            {METRICS.map((m) => (
              <Link
                key={m.key}
                href={`${ANALYTICS_PATH}${query({ trend: m.key })}`}
                scroll={false}
                aria-current={m.key === trend ? "true" : undefined}
                className={cn("type-label inline-flex min-h-11 items-center rounded-control border px-3 no-underline", m.key === trend ? "border-madder bg-sage font-semibold text-madder" : "border-field-border text-ink hover:bg-sage")}
              >
                {m.label}
              </Link>
            ))}
          </nav>
          <p className="type-label flex flex-wrap gap-4">
            <span>
              <span aria-hidden="true" className="mr-2 inline-block w-6 border-t-2 border-peacock align-middle" />
              Selected period
            </span>
            <span>
              <span aria-hidden="true" className="mr-2 inline-block w-6 border-t-2 border-dashed border-madder align-middle" />
              Previous period
            </span>
          </p>
          <TrendChart
            metric={trend}
            current={report.daily.map((d) => ({ day: d.day, value: d.values[trend] }))}
            previous={report.daily.map((d) => ({ day: d.previousDay, value: d.previousValues[trend] }))}
          />
          <details>
            <summary className="type-label min-h-11 cursor-pointer font-semibold text-action">Show as a table</summary>
            <div className="overflow-x-auto">
              <DailyTable metric={trend} daily={report.daily} />
            </div>
          </details>
        </div>
      </Panel>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Bars title="Top products · units ordered" rows={report.products} empty="No units were ordered in this period." />
        <Bars title="Order mix · by payment method" rows={report.mix} empty="No orders were confirmed in this period." />
      </div>
      <ReportFooter refreshedAt={report.refreshedAt} />
    </>
  );
}
