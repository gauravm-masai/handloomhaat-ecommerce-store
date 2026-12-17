import Link from "next/link";
import { Note, PageHeading, Panel, Pill, td, textButton, th } from "@/components/staff/ui";
import { formatCalendarDate, formatDay } from "@/lib/dates";
import { formatInr } from "@/lib/money";
import { EARNINGS_PERMISSION, getMyEarnings } from "@/modules/artisans/earnings";
import { requireStaff } from "@/modules/staff-auth/session";

/** Whose figures are shown comes from the signed-in account, never from the address. */
export default async function MyEarningsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has(EARNINGS_PERMISSION)) return null;
  const earnings = await getMyEarnings(actor.id, (await searchParams).page);
  if (!earnings.linked) {
    return (
      <>
        <PageHeading title="My earnings" />
        <Note>Your login is not linked to a maker profile yet. Ask your Access Administrator to link it.</Note>
      </>
    );
  }
  const { entries, total, page, pages } = earnings;
  const totals = [
    ["Total", earnings.totalPaise],
    ["Paid", earnings.paidPaise],
    ["Pending", earnings.pendingPaise],
  ] as const;

  return (
    <>
      <PageHeading title="My earnings" />
      <div className="mb-4">
        <Note>These are illustrative figures for this simulation. No money is transferred.</Note>
      </div>
      <dl className="mb-4 grid gap-4 sm:grid-cols-4">
        {totals.map(([label, paise]) => (
          <div key={label} className="rounded-panel border border-parchment bg-ivory p-4">
            <dt className="type-label text-muted">{label}</dt>
            <dd className="type-section text-peacock">{formatInr(paise)}</dd>
          </div>
        ))}
        <div className="rounded-panel border border-parchment bg-ivory p-4">
          <dt className="type-label text-muted">Completed made-to-order jobs</dt>
          <dd className="type-section text-peacock">{earnings.completedJobs}</dd>
          <dd>
            <Link href="/internal/maker/work?view=ready" className={textButton}>
              See completed work
            </Link>
          </dd>
        </div>
      </dl>

      <p className="type-label mb-4 text-muted">
        The {total} payment entries below cover every piece sold from you: {earnings.madeToOrderEntries} made to order (these have jobs) and {earnings.readyMadeEntries} ready-made (no job). Completed jobs counts only
        made-to-order pieces marked ready, so it is smaller than the number of entries.
      </p>
      <Panel>
        {entries.length === 0 ? (
          <p className="type-body p-10 text-center">No earnings have been recorded yet.</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Payment history</caption>
              <thead className="bg-sage">
                <tr>
                  <th scope="col" className={th}>Job</th>
                  <th scope="col" className={th}>Item</th>
                  <th scope="col" className={th}>Entered</th>
                  <th scope="col" className={th}>Status</th>
                  <th scope="col" className={th}>Paid on</th>
                  <th scope="col" className={`${th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="border-t border-parchment">
                    <td className={td}>
                      <span className="block font-semibold whitespace-nowrap">{e.job ? (e.job.madeToOrder ? e.job.ref : "Ready-made") : "No job"}</span>
                      {e.job ? <span className="block text-muted whitespace-nowrap">{e.job.orderRef}</span> : null}
                    </td>
                    <td className={td}>
                      {e.job ? (
                        <>
                          <span className="block">{e.job.item}</span>
                          <span className="block text-muted">Quantity {e.job.quantity}</span>
                        </>
                      ) : null}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{formatCalendarDate(e.entered)}</td>
                    <td className={td}>
                      <Pill tone={e.paidAt ? "plain" : "off"}>{e.paidAt ? "Paid" : "Pending"}</Pill>
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{e.paidAt ? formatDay(e.paidAt) : "Not yet"}</td>
                    <td className={`${td} whitespace-nowrap text-right font-semibold`}>{formatInr(e.amountPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 ? (
          <nav aria-label="Pages" className="flex items-center justify-between gap-3 border-t border-parchment px-4 py-3">
            <p className="type-label text-muted">
              Page {page} of {pages}, {total} entries
            </p>
            <div className="flex gap-4">
              {page > 1 ? (
                <Link href={`/internal/maker/earnings?page=${page - 1}`} className={textButton}>
                  Previous
                </Link>
              ) : null}
              {page < pages ? (
                <Link href={`/internal/maker/earnings?page=${page + 1}`} className={textButton}>
                  Next
                </Link>
              ) : null}
            </div>
          </nav>
        ) : null}
      </Panel>
    </>
  );
}
