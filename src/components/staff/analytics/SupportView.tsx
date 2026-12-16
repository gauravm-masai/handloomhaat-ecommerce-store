import type { SupportReport } from "@/modules/analytics/support";
import type { Group } from "@/modules/analytics/support-rules";
import { Note, PageHeading, Panel, td, th } from "../ui";
import { PeriodBar } from "./PeriodBar";
import { RefreshButton } from "./RefreshButton";
import { ANALYTICS_PATH, ReportFooter } from "./shared";

const count = (n: number) => n.toLocaleString("en-IN");
const oneDecimal = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 1 });

export function SupportView({ report: r, today }: { report: SupportReport; today: string }) {
  const figures: [string, number][] = [
    ["Opened", r.opened],
    ["Resolved", r.resolved],
    ["Reopened", r.reopened],
    ["Outstanding at the close", r.outstanding],
  ];
  const groups: [string, Group][] = [
    ["AI only", r.ai],
    ["Human-assisted", r.human],
  ];
  return (
    <>
      <PageHeading title="Customer support" action={<RefreshButton />} />
      <PeriodBar path={`${ANALYTICS_PATH}/support`} period={r.period} today={today} />

      <dl className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label} className="rounded-panel bg-sage p-5">
            <dt className="type-label text-peacock">{label}</dt>
            <dd className="type-section tabular-nums text-peacock">{count(value)}</dd>
          </div>
        ))}
      </dl>

      <Panel>
        <h2 className="type-section px-5 py-4 text-peacock">Resolved tickets</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse tabular-nums">
            <caption className="sr-only">Resolved tickets by who helped</caption>
            <thead className="bg-sage">
              <tr>
                {["Resolution", "Tickets", "Median hours", "Average rating", "Ratings"].map((h) => (
                  <th key={h} scope="col" className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map(([label, g]) => (
                <tr key={label} className="border-t border-parchment">
                  <th scope="row" className={`${td} text-left font-medium`}>
                    {label}
                  </th>
                  <td className={td}>{count(g.resolved)}</td>
                  <td className={td}>{g.medianHours === null ? "—" : oneDecimal(g.medianHours)}</td>
                  <td className={td}>{g.averageRating === null ? "—" : `${oneDecimal(g.averageRating)} / 5`}</td>
                  <td className={td}>{count(g.ratings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="mt-4">
        <Panel>
          <div className="p-5">
            <h2 className="type-section text-peacock">Human handoffs</h2>
            <p className="type-body mt-2">
              {count(r.handoffs)} of the {count(r.opened)} tickets opened in these dates went to a person. Each counts once, however often it was reassigned.
            </p>
          </div>
        </Panel>
      </div>
      <div className="mt-4">
        <Note>Time runs from first submission to final resolution. Unrated tickets are left out of the average, and chats without a ticket are not counted.</Note>
      </div>
      <ReportFooter refreshedAt={r.refreshedAt} />
    </>
  );
}
