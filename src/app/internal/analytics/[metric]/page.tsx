import Link from "next/link";
import { notFound } from "next/navigation";
import { DailyTable } from "@/components/staff/analytics/DailyTable";
import { PeriodBar } from "@/components/staff/analytics/PeriodBar";
import { RefreshButton } from "@/components/staff/analytics/RefreshButton";
import { ANALYTICS_PATH, ReportFooter } from "@/components/staff/analytics/shared";
import { PageHeading, Panel, textButton } from "@/components/staff/ui";
import { change, isMetric, METRICS, showValue } from "@/modules/analytics/metrics";
import { periodParams, type PeriodQuery } from "@/modules/analytics/period";
import { getMetric } from "@/modules/analytics/service";
import { istDate } from "@/modules/marketing/rules";
import { requireStaff } from "@/modules/staff-auth/session";

type Props = { params: Promise<{ metric: string }>; searchParams: Promise<PeriodQuery> };

export default async function MetricPage({ params, searchParams }: Props) {
  const actor = await requireStaff();
  if (!actor.permissions.has("report.metric.view")) return <p className="type-body">Your role does not include metric details.</p>;
  const { metric } = await params;
  if (!isMetric(metric)) notFound();
  const report = await getMetric(actor.id, metric, await searchParams);
  const info = METRICS.find((m) => m.key === metric)!;
  const query = new URLSearchParams(periodParams(report.period)).toString();
  return (
    <>
      <Link href={query ? `${ANALYTICS_PATH}?${query}` : ANALYTICS_PATH} className={textButton}>
        ← Back to overview
      </Link>
      <PageHeading title={info.label} action={<RefreshButton />} />
      <PeriodBar path={`${ANALYTICS_PATH}/${metric}`} period={report.period} today={istDate(new Date())} />
      <div className="mb-4 rounded-panel bg-sage p-5">
        <p className="type-section tabular-nums text-peacock">{showValue(metric, report.totals[metric])}</p>
        <p className="type-label text-peacock">{change(metric, report.totals[metric], report.previousTotals[metric])}</p>
        <p className="type-label mt-2 text-peacock">{info.basis}</p>
      </div>
      <Panel>
        <div className="overflow-x-auto">
          <DailyTable metric={metric} daily={report.daily} />
        </div>
      </Panel>
      <ReportFooter refreshedAt={report.refreshedAt} />
    </>
  );
}
