import { formatInr } from "@/lib/money";
import type { FinanceReport } from "@/modules/analytics/finance";
import { change, showValue } from "@/modules/analytics/metrics";
import type { Method } from "@/modules/checkout/contracts";
import { Alert, Note, PageHeading, Panel, td, th } from "../ui";
import { PeriodBar } from "./PeriodBar";
import { RefreshButton } from "./RefreshButton";
import { ANALYTICS_PATH, ReportFooter } from "./shared";

const METHOD_LABELS: Record<Method, string> = { UPI: "UPI", CARD: "Card", NET_BANKING: "Net banking" };
const count = (n: number) => n.toLocaleString("en-IN");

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

export function FinanceView({ report: r, today }: { report: FinanceReport; today: string }) {
  const figures = [
    ["Verified receipts", r.receipts, r.previousReceipts],
    ["− Completed refunds", r.totals.refunds, r.previousTotals.refunds],
    ["= Net collections", r.totals.net, r.previousTotals.net],
  ] as const;
  const total = (pick: (m: FinanceReport["methods"][number]) => number) => r.methods.reduce((n, m) => n + pick(m), 0);
  const awaiting = r.states.find((s) => s.state === "PENDING_REVIEW")!;

  return (
    <>
      <PageHeading title="Payments & refunds" action={<RefreshButton />} />
      <PeriodBar path={`${ANALYTICS_PATH}/finance`} period={r.period} today={today} />
      {r.totals.net === "unavailable" ? <Alert>Some records could not be read. Figures are marked Unavailable, not zero. Use Refresh to try again.</Alert> : null}

      <dl className="mb-4 grid gap-4 sm:grid-cols-3">
        {figures.map(([label, now, before]) => (
          <div key={label} className="rounded-panel border border-parchment bg-ivory p-5">
            <dt className="type-label text-muted">{label}</dt>
            <dd className="type-section tabular-nums text-peacock">{showValue("net", now)}</dd>
            <dd className="type-label text-muted">{change("net", now, before)}</dd>
          </div>
        ))}
      </dl>

      <Table
        title="Simulated payment tries"
        head={["Method", "Successful", "Failed", "Collected"]}
        rows={r.methods.map((m) => [METHOD_LABELS[m.method], count(m.successful), count(m.failed), formatInr(m.collectedPaise)])}
        foot={["Total", count(total((m) => m.successful)), count(total((m) => m.failed)), formatInr(total((m) => m.collectedPaise))]}
      />

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Table title="Simulated refunds" head={["State", "Count", "Amount"]} rows={r.states.map((s) => [s.label, count(s.count), formatInr(s.paise)])} />
        <Table
          title="Exceptions"
          head={["Type", "Count", "Amount"]}
          rows={[
            ["Payment enquiries raised", count(r.enquiries.count), formatInr(r.enquiries.paise)],
            ["Payments not matching their order", count(r.unmatched.count), formatInr(r.unmatched.paise)],
            ["Refunds awaiting human review", count(awaiting.count), formatInr(awaiting.paise)],
          ]}
        />
      </div>
      <div className="mt-4">
        <Note>
          Requested, pending review and processing are as at the close of the period. Declined and completed are those decided or paid within it. Only completed refunds reduce collections.
          Orders with nothing to pay have no receipt.
        </Note>
      </div>
      <ReportFooter refreshedAt={r.refreshedAt} />
    </>
  );
}
