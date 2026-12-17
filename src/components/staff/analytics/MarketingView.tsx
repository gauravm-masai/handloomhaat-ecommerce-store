import { Button } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import type { MarketingReport } from "@/modules/analytics/marketing";
import { periodParams } from "@/modules/analytics/period";
import { clickThrough } from "@/modules/funnel/campaign-rules";
import { control, Note, PageHeading, Panel, td, th } from "../ui";
import { PeriodBar } from "./PeriodBar";
import { RefreshButton } from "./RefreshButton";
import { ANALYTICS_PATH, ReportFooter } from "./shared";

const PATH = `${ANALYTICS_PATH}/marketing`;
const count = (n: number) => n.toLocaleString("en-IN");
const tierName = (tier: string) => `${tier.charAt(0)}${tier.slice(1).toLowerCase()}`;

export function MarketingView({ report: r, today }: { report: MarketingReport; today: string }) {
  const keep: Record<string, string> = r.campaign ? { campaign: r.campaign } : {};
  const members: [string, number][] = [["Enrolments in these dates", r.enrolments], ...r.tiers.map((t): [string, number] => [`${tierName(t.tier)} at the close`, t.count])];
  const statement: [string, number][] = [["Opening", r.openingPoints], ...r.activity.map((a): [string, number] => [a.label, a.points]), ["Closing (outstanding)", r.closingPoints]];
  return (
    <>
      <PageHeading title="Marketing & loyalty" action={<RefreshButton />} />
      <PeriodBar path={PATH} period={r.period} today={today} keep={keep} />

      <Panel>
        <h2 className="type-section px-5 pt-4 text-peacock">Campaign performance</h2>
        <form key={r.campaign} method="get" action={PATH} className="flex flex-wrap items-end gap-3 px-5 py-4">
          {Object.entries(periodParams(r.period)).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <label className="type-label flex flex-col gap-1 font-medium">
            Campaign
            <select name="campaign" defaultValue={r.campaign} className={control}>
              <option value="">All campaigns</option>
              {r.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="accent">
            Apply filter
          </Button>
        </form>
        {r.byCampaign.length === 0 ? (
          <p className="type-body p-5">There are no campaigns yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse tabular-nums">
              <caption className="sr-only">Campaign performance</caption>
              <thead className="bg-sage">
                <tr>
                  {["Campaign", "Views", "Clicks", "Click-through", "Confirmed orders", "Discounts granted"].map((h) => (
                    <th key={h} scope="col" className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.byCampaign.map((c) => (
                  <tr key={c.id} className="border-t border-parchment">
                    <th scope="row" className={`${td} text-left font-medium`}>
                      {c.name}
                    </th>
                    <td className={td}>{count(c.views)}</td>
                    <td className={td}>{count(c.clicks)}</td>
                    <td className={td}>{c.clickThroughPct === null ? "–" : `${c.clickThroughPct}%`}</td>
                    <td className={td}>{count(c.orders)}</td>
                    <td className={td}>{formatInr(c.discountPaise)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-gold font-semibold">
                  <td className={td}>Total</td>
                  <td className={td}>{count(r.views)}</td>
                  <td className={td}>{count(r.clicks)}</td>
                  <td className={td}>{r.views ? `${clickThrough(r.views, r.clicks)}%` : "–"}</td>
                  <td className={td}>{count(r.orders)}</td>
                  <td className={td}>{formatInr(r.discountPaise)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      <h2 className="type-section mb-3 mt-6 text-peacock">Loyalty programme · all campaigns</h2>
      <dl className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {members.map(([label, value]) => (
          <div key={label} className="rounded-panel bg-sage p-5">
            <dt className="type-label text-peacock">{label}</dt>
            <dd className="type-section tabular-nums text-peacock">{count(value)}</dd>
          </div>
        ))}
      </dl>

      <Panel>
        <h3 className="type-section px-5 py-4 text-peacock">Points statement</h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse tabular-nums">
            <caption className="sr-only">Points statement</caption>
            <thead className="bg-sage">
              <tr>
                <th scope="col" className={th}>Line</th>
                <th scope="col" className={th}>Points</th>
              </tr>
            </thead>
            <tbody>
              {statement.map(([label, value]) => (
                <tr key={label} className="border-t border-parchment">
                  <th scope="row" className={`${td} text-left font-medium`}>
                    {label}
                  </th>
                  <td className={td}>{count(value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <div className="mt-4">
        <Note>The campaign filter applies to campaign results only. Points redeemed, expired and reversed show as minus figures, so the lines add up to the closing balance. Views and clicks are counted for campaign banners and featured collections on the homepage, once for each visitor and minute; click-through is clicks as a share of views.</Note>
      </div>
      <ReportFooter refreshedAt={r.refreshedAt} />
    </>
  );
}
