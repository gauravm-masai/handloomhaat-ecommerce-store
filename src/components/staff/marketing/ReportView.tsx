import { Button } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import { clickThrough } from "@/modules/funnel/campaign-rules";
import type { getReport } from "@/modules/marketing/reports";
import { Alert, control, PageHeading, Panel, td, th } from "../ui";

type Report = Awaited<ReturnType<typeof getReport>>;

function Totals({ items }: { items: [string, string | number][] }) {
  return (
    <dl className="mb-4 grid gap-4 sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-panel bg-sage p-5">
          <dt className="type-label text-peacock">{label}</dt>
          <dd className="type-section text-peacock">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Table({ caption, head, rows, empty }: { caption: string; head: string[]; rows: (string | number)[][]; empty: string }) {
  return (
    <Panel>
      {rows.length === 0 ? (
        <p className="type-body p-8 text-center">{empty}</p>
      ) : (
        <table className="w-full border-collapse">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-sage">
            <tr>
              {head.map((h) => (
                <th key={h} scope="col" className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={String(row[0])} className="border-t border-parchment">
                {row.map((cell, i) => (
                  <td key={i} className={td}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

export function ReportView({ report: r }: { report: Report }) {
  return (
    <>
      <PageHeading title="Reports" />
      <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
        <label className="type-label flex flex-col gap-2 font-medium">
          From
          <input type="date" name="from" defaultValue={r.from} className={control} />
        </label>
        <label className="type-label flex flex-col gap-2 font-medium">
          Through
          <input type="date" name="to" defaultValue={r.to} className={control} />
        </label>
        <label className="type-label flex flex-col gap-2 font-medium">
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
          Apply filters
        </Button>
      </form>
      {r.invalid ? <Alert>The start date is after the end date.</Alert> : null}

      <h2 className="type-section mb-3 text-peacock">Campaign performance</h2>
      <Totals items={[["Confirmed orders", r.orders.length], ["Discounts", formatInr(r.discountPaise)], ["Points earned on these orders", r.earned]]} />
      <Table
        caption="Campaign orders"
        head={["Order", "Date", "Discount", "Points earned", "Points redeemed"]}
        rows={r.orders.map((o) => [o.number, o.at, formatInr(o.discountPaise), o.earned, o.redeemed])}
        empty="No confirmed order used a campaign offer in this period."
      />

      <h2 className="type-section mb-3 mt-8 text-peacock">Campaign reach</h2>
      <Totals items={[["Views", r.views], ["Clicks", r.clicks], ["Click-through", r.views ? `${clickThrough(r.views, r.clicks)}%` : "–"]]} />
      <Table
        caption="Campaign views and clicks"
        head={["Campaign", "Views", "Clicks", "Click-through"]}
        rows={r.byCampaign.map((c) => [c.name, c.views, c.clicks, c.clickThroughPct === null ? "–" : `${c.clickThroughPct}%`])}
        empty="There are no campaigns yet."
      />
      <p className="type-label mt-2 text-muted">Counted for campaign banners and featured collections on the homepage, once for each visitor and minute. Click-through is clicks as a share of views.</p>

      <h2 className="type-section mb-3 mt-8 text-peacock">Programme totals · all campaigns</h2>
      <Totals items={[["Enrolments", r.enrolments], ["Opening points", r.openingPoints], ["Closing points (outstanding)", r.closingPoints]]} />
      <Table caption="Points activity" head={["Activity", "Net points"]} rows={r.activity.map((a) => [a.label, a.points])} empty="No activity." />

      <h2 className="type-section mb-3 mt-8 text-peacock">Membership at the end of these dates</h2>
      <Totals items={r.tiers.map((t) => [`${t.tier.charAt(0)}${t.tier.slice(1).toLowerCase()} members`, t.count])} />
    </>
  );
}
