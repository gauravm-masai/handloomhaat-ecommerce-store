import { formatInr } from "@/lib/money";
import { showValue } from "@/modules/analytics/metrics";
import { periodParams } from "@/modules/analytics/period";
import type { Sales } from "@/modules/analytics/sales";
import { Alert, Note, PageHeading, Panel, td, th } from "../ui";
import { dayLabel, PeriodBar } from "./PeriodBar";
import { RefreshButton } from "./RefreshButton";
import { ANALYTICS_PATH, Bars, MetricCards, ReportFooter } from "./shared";

function Figures({ items }: { items: [string, string, string?][] }) {
  return (
    <dl className="mb-3 grid gap-4 sm:grid-cols-3">
      {items.map(([label, value, detail]) => (
        <div key={label} className="rounded-panel bg-sage p-5">
          <dt className="type-label text-peacock">{label}</dt>
          <dd className="type-section tabular-nums text-peacock">{value}</dd>
          {detail ? <dd className="type-label text-peacock">{detail}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

function Table({ title, head, rows, foot }: { title: string; head: string[]; rows: string[][]; foot?: string[] }) {
  return (
    <Panel>
      <h2 className="type-section px-5 py-4 text-peacock">{title}</h2>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse tabular-nums">
          <caption className="sr-only">{title}</caption>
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
            {rows.map(([first, ...rest]) => (
              <tr key={first} className="border-t border-parchment">
                <th scope="row" className={`${td} text-left font-medium`}>
                  {first}
                </th>
                {rest.map((cell, i) => (
                  <td key={i} className={td}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {foot ? (
            <tfoot>
              <tr className="border-t-2 border-gold font-semibold">
                {foot.map((cell, i) => (
                  <td key={i} className={td}>
                    {cell}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </Panel>
  );
}

export function SalesView({ report: r, today, canDrill }: { report: Sales; today: string; canDrill: boolean }) {
  const query = new URLSearchParams(periodParams(r.period)).toString();
  const total = [showValue("orders", r.totals.orders), showValue("booked", r.totals.booked)];
  return (
    <>
      <PageHeading title="Sales & orders" action={<RefreshButton />} />
      <PeriodBar path={`${ANALYTICS_PATH}/sales`} period={r.period} today={today} />
      {r.totals.booked === "unavailable" ? <Alert>Orders could not be read. Figures are marked Unavailable, not zero. Use Refresh to try again.</Alert> : null}

      <MetricCards keys={["booked", "orders", "aov", "refunds"]} totals={r.totals} previousTotals={r.previousTotals} detailQuery={canDrill ? (query ? `?${query}` : "") : null} />

      <Figures
        items={[
          ["Orders with a cancellation", r.cancelled.orders.toLocaleString("en-IN"), `${r.cancelled.whole} fully cancelled · ${r.cancelled.part} partly`],
          ["Cancelled value", formatInr(r.cancelled.paise)],
          ["Gift coupon value redeemed", formatInr(r.couponPaise)],
        ]}
      />
      <div className="mb-4">
        <Note>Cancellations are counted on the day they were made. The original booking stays as it was.</Note>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {r.methods ? (
          <Table
            title="Payment methods"
            head={["Method", "Orders", "Booked sales"]}
            rows={r.methods.map((m) => [m.label, m.orders.toLocaleString("en-IN"), formatInr(m.paise)])}
            foot={["Total", ...total]}
          />
        ) : (
          <Bars title="Payment methods" rows={null} empty="" />
        )}
        <Bars title="Fulfilment at period close · simulated" rows={r.fulfilment} empty="No orders were confirmed in this period." />
      </div>

      <div className="mt-4">
        <Table
          title="Daily bookings"
          head={["Day", "Orders", "Booked sales", "Average order"]}
          rows={r.daily.map((d) => [dayLabel(d.day), showValue("orders", d.values.orders), showValue("booked", d.values.booked), showValue("aov", d.values.aov)])}
          foot={["Total", ...total, showValue("aov", r.totals.aov)]}
        />
      </div>
      <ReportFooter refreshedAt={r.refreshedAt} />
    </>
  );
}
