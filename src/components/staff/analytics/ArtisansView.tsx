import type { Production } from "@/modules/analytics/artisans";
import { PageHeading, Panel, td, th } from "../ui";
import { PeriodBar } from "./PeriodBar";
import { RefreshButton } from "./RefreshButton";
import { ANALYTICS_PATH, ReportFooter } from "./shared";

const count = (n: number) => n.toLocaleString("en-IN");

export function ArtisansView({ report: r, today }: { report: Production; today: string }) {
  const figures: [string, number][] = [
    ["Jobs assigned", r.totals.jobs],
    ["Ready", r.totals.ready],
    ["Overdue", r.totals.overdue],
    ["In progress", r.totals.inProgress],
  ];
  return (
    <>
      <PageHeading title="Artisan production" action={<RefreshButton />} />
      <PeriodBar path={`${ANALYTICS_PATH}/artisans`} period={r.period} today={today} />

      <dl className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label} className="rounded-panel bg-sage p-5">
            <dt className="type-label text-peacock">{label}</dt>
            <dd className="type-section tabular-nums text-peacock">{count(value)}</dd>
          </div>
        ))}
      </dl>

      <Panel>
        <h2 className="type-section px-5 pt-4 text-peacock">Work by assigned artisan</h2>
        <p className="type-label px-5 pb-4 text-muted">
          Made-to-order jobs assigned in these dates, as they stood at the close. Overdue means past the due date and not ready. Work a manager records counts for the assigned artisan.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse tabular-nums">
            <caption className="sr-only">Work by assigned artisan</caption>
            <thead className="bg-sage">
              <tr>
                {["Artisan", "Jobs", "Ready", "Overdue", "In progress"].map((h) => (
                  <th key={h} scope="col" className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.makers.map((m) => (
                <tr key={m.weaverId} className="border-t border-parchment">
                  <th scope="row" className={`${td} text-left font-medium`}>
                    {m.maker}
                  </th>
                  <td className={td}>{count(m.jobs)}</td>
                  <td className={td}>{count(m.ready)}</td>
                  <td className={m.overdue > 0 ? `${td} font-semibold text-madder` : td}>{count(m.overdue)}</td>
                  <td className={td}>{count(m.inProgress)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-gold font-semibold">
                <td className={td}>Total</td>
                {figures.map(([label, value]) => (
                  <td key={label} className={td}>
                    {count(value)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </Panel>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {["Production stages", "Delivery performance"].map((title) => (
          <Panel key={title}>
            <div className="p-5">
              <h2 className="type-section text-peacock">{title}</h2>
              <p className="type-body mt-2 text-muted">Coming soon</p>
            </div>
          </Panel>
        ))}
      </div>
      <ReportFooter refreshedAt={r.refreshedAt} />
    </>
  );
}
