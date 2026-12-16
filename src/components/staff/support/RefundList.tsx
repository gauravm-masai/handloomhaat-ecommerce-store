import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import type { listStaffRefunds } from "@/modules/support/orders";
import { Select } from "../marketing/shared";
import { PageHeading, Panel, Pill, td, th } from "../ui";
import { words } from "./labels";
import { PageLinks } from "./PageLinks";

type Props = Awaited<ReturnType<typeof listStaffRefunds>>;
const STATUSES = ["REQUESTED", "PENDING_REVIEW", "PROCESSING", "COMPLETED", "DECLINED"];

export function RefundList({ filter, rows, total, pages }: Props) {
  const href = (page: number) => `?${new URLSearchParams({ status: filter.status, page: String(page) })}`;

  return (
    <>
      <PageHeading title="Refunds" />
      <p className="type-body mb-4">The Human Finance Manager decides and processes every refund.</p>
      <Panel>
        <form method="get" key={href(1)} className="flex flex-wrap items-end gap-3 p-4">
          <Select label="Status" name="status" defaultValue={filter.status} options={[{ value: "", label: "All" }, ...STATUSES.map((value) => ({ value, label: words(value) }))]} />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">No refund requests.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Refund requests, newest first</caption>
              <thead className="bg-sage">
                <tr>
                  {["Refund", "Customer", "Requested", "Confirmed", "Status"].map((h) => (
                    <th key={h} scope="col" className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-parchment">
                    <td className={td}>
                      <Link href={`/internal/support/orders/${r.orderId}`} className="block font-semibold text-action underline underline-offset-4">
                        {r.code} · {r.order}
                      </Link>
                      <span className="block break-words">{r.items}</span>
                      <span className="text-muted break-words">{[r.reason, r.ticket, r.askedLabel].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className={td}>{r.customer}</td>
                    <td className={td}>{formatInr(r.requestedPaise)}</td>
                    <td className={td}>{r.confirmedPaise === null ? "Not confirmed" : formatInr(r.confirmedPaise)}</td>
                    <td className={td}>
                      <Pill>{words(r.status)}</Pill>
                      {r.reference ? <span className="block text-muted">Payment {r.reference}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PageLinks page={filter.page} pages={pages} total={total} noun="request" href={href} />
      </Panel>
    </>
  );
}
