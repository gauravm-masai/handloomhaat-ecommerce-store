import type { CustomerReport } from "@/modules/analytics/customers";
import { Note, PageHeading, Panel, td, th } from "../ui";
import { PeriodBar } from "./PeriodBar";
import { RefreshButton } from "./RefreshButton";
import { ANALYTICS_PATH, ReportFooter } from "./shared";

const count = (n: number) => n.toLocaleString("en-IN");
const share = (n: number | null) => (n === null ? "—" : `${n.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`);
const STEP_LABEL = { PRODUCT_VIEW: "Viewed a product", CART: "Opened the bag", CHECKOUT: "Reached checkout", CONFIRMATION: "Placed an order" };

export function CustomersView({ report: r, today }: { report: CustomerReport; today: string }) {
  const figures: [string, number][] = [
    ["Registrations", r.registrations],
    ["Purchasing customers", r.buyers],
    ["First-time buyers", r.firstTime],
    ["Returning buyers", r.returning],
  ];
  const features: [string, { sessions: number; ordered: number }][] = [
    ["AI stylist", r.funnel.stylist],
    ["Virtual try-on", r.funnel.tryOn],
  ];
  const unused = features.every(([, f]) => f.sessions === 0);
  return (
    <>
      <PageHeading title="Customers & funnel" action={<RefreshButton />} />
      <PeriodBar path={`${ANALYTICS_PATH}/customers`} period={r.period} today={today} />

      <dl className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label} className="rounded-panel bg-sage p-5">
            <dt className="type-label text-peacock">{label}</dt>
            <dd className="type-section tabular-nums text-peacock">{count(value)}</dd>
          </div>
        ))}
      </dl>

      <Panel>
        <h2 className="type-section px-5 py-4 text-peacock">Visit funnel</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse tabular-nums">
            <caption className="sr-only">Visits reaching each step, in order</caption>
            <thead className="bg-sage">
              <tr>
                {["Step", "Visits", "Of product viewers"].map((h) => (
                  <th key={h} scope="col" className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.funnel.steps.map((s) => (
                <tr key={s.step} className="border-t border-parchment">
                  <th scope="row" className={`${td} text-left font-medium`}>
                    {STEP_LABEL[s.step]}
                  </th>
                  <td className={td}>{count(s.sessions)}</td>
                  <td className={td}>
                    {share(s.percent)}
                    <span aria-hidden="true" className="mt-1 block h-2 bg-parchment">
                      <span className="block h-2 bg-peacock" style={{ width: `${s.percent ?? 0}%` }} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="mt-4">
        <Panel>
          <h2 className="type-section px-5 py-4 text-peacock">AI stylist and try-on</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse tabular-nums">
              <caption className="sr-only">Visits using each feature and then ordering</caption>
              <thead className="bg-sage">
                <tr>
                  {["Feature", "Visits using it", "Then ordered in the same visit"].map((h) => (
                    <th key={h} scope="col" className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {features.map(([label, f]) => (
                  <tr key={label} className="border-t border-parchment">
                    <th scope="row" className={`${td} text-left font-medium`}>
                      {label}
                    </th>
                    <td className={td}>{count(f.sessions)}</td>
                    <td className={td}>{count(f.ordered)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {unused ? <p className="type-label px-5 py-3 text-muted">These features are not in the store yet, so nothing is recorded for them.</p> : null}
        </Panel>
      </div>
      <div className="mt-4">
        <Note>
          A visit ends after 30 minutes without activity and counts in the dates it began. Each step counts once per visit. A first-time buyer had no order before these dates. Visits from
          browsers that block cookies or scripts are not counted.
        </Note>
      </div>
      <ReportFooter refreshedAt={r.refreshedAt} />
    </>
  );
}
