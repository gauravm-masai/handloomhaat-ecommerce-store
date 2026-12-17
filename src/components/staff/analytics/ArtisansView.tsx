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
        <Panel>
          <h2 className="type-section px-5 pt-4 text-peacock">Production stages</h2>
          <p className="type-label px-5 pb-4 text-muted">Where each of these jobs had got to at the close, from being made to delivered.</p>
          <table className="w-full border-collapse tabular-nums">
            <caption className="sr-only">Production stages</caption>
            <thead className="bg-sage">
              <tr>
                {["Stage", "Jobs", "Share"].map((h) => (
                  <th key={h} scope="col" className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.stages.map((st) => (
                <tr key={st.name} className="border-t border-parchment">
                  <th scope="row" className={`${td} text-left font-medium`}>
                    {st.name}
                  </th>
                  <td className={st.name === "Overdue" && st.jobs > 0 ? `${td} font-semibold text-madder` : td}>{count(st.jobs)}</td>
                  <td className={td}>{r.totals.jobs ? `${Math.round((st.jobs / r.totals.jobs) * 100)}%` : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel>
          <h2 className="type-section px-5 pt-4 text-peacock">Delivery performance</h2>
          <p className="type-label px-5 pb-4 text-muted">
            Delivered by the close against the date promised to the customer. Late open means not delivered yet and already past the promised date.
          </p>
          <dl className="grid gap-4 px-5 pb-4 sm:grid-cols-3">
            {[
              ["Delivered on time", r.deliveryTotals.delivered ? `${Math.round((r.deliveryTotals.onTime / r.deliveryTotals.delivered) * 100)}%` : "–"],
              ["Delivered late", `${count(r.deliveryTotals.late)}${r.deliveryTotals.late ? ` · avg ${r.deliveryTotals.averageDaysLate.toFixed(1)} days` : ""}`],
              ["Late and still open", count(r.deliveryTotals.openLate)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-panel bg-sage p-4">
                <dt className="type-label text-peacock">{label}</dt>
                <dd className="type-body font-semibold tabular-nums text-peacock">{value}</dd>
              </div>
            ))}
          </dl>
          {r.delivery.length === 0 ? (
            <p className="type-body px-5 pb-5 text-muted">No made-to-order job in these dates has been delivered or is past its promised date.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse tabular-nums">
                <caption className="sr-only">Delivery performance by artisan</caption>
                <thead className="bg-sage">
                  <tr>
                    {["Artisan", "Delivered", "On time", "Late", "Late open"].map((h) => (
                      <th key={h} scope="col" className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.delivery.map((d) => (
                    <tr key={d.weaverId} className="border-t border-parchment">
                      <th scope="row" className={`${td} text-left font-medium`}>
                        {d.maker}
                      </th>
                      <td className={td}>{count(d.delivered)}</td>
                      <td className={td}>{count(d.onTime)}</td>
                      <td className={td}>{count(d.late)}</td>
                      <td className={d.openLate > 0 ? `${td} font-semibold text-madder` : td}>{count(d.openLate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
      <ReportFooter refreshedAt={r.refreshedAt} />
    </>
  );
}
