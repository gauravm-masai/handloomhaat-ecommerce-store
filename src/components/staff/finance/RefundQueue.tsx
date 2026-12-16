import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import type { listRefundQueue } from "@/modules/finance/refunds";
import { Select } from "../marketing/shared";
import { words } from "../support/labels";
import { PageLinks } from "../support/PageLinks";
import { PageHeading, Panel, Pill, td, th } from "../ui";

type Props = Awaited<ReturnType<typeof listRefundQueue>>;

export function RefundQueue({ filter, rows, total, pages, counts }: Props) {
  const href = (page: number, status: string = filter.status) => `?${new URLSearchParams({ q: filter.search, status, page: String(page) })}`;

  return (
    <>
      <PageHeading title="Refund requests" />
      <nav aria-label="Requests by status" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {counts.map((c) => (
          <Link
            key={c.status}
            href={href(1, c.status)}
            aria-current={filter.status === c.status ? "page" : undefined}
            className={cn("rounded-panel border-2 bg-sage px-4 py-3 text-peacock no-underline", filter.status === c.status ? "border-madder" : "border-transparent")}
          >
            <span className="type-label block">{words(c.status)}</span>
            <span className="type-section block tabular-nums">{c.count}</span>
          </Link>
        ))}
      </nav>
      <Panel>
        <form method="get" key={href(1)} className="flex flex-wrap items-end gap-3 p-4">
          <Field label="Search refund, ticket, order, payment or customer" name="q" type="search" defaultValue={filter.search} />
          <Select label="Status" name="status" defaultValue={filter.status} options={[{ value: "", label: "All" }, ...counts.map((c) => ({ value: c.status, label: words(c.status) }))]} />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">No refund requests match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Refund requests, longest waiting first</caption>
              <thead className="bg-sage">
                <tr>
                  {["Request", "Order and customer", "Reason", "Amount", "Status"].map((h) => (
                    <th key={h} scope="col" className={cn(th, h === "Amount" && "text-right")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-parchment">
                    <td className={td}>
                      <Link href={`/internal/finance/refunds/${r.id}`} className="block font-semibold text-action underline underline-offset-4">
                        {r.code}
                      </Link>
                      <span className="text-muted">
                        {r.ticket ? `${r.ticket} · ` : ""}
                        {r.askedLabel}
                      </span>
                    </td>
                    <td className={td}>
                      <span className="block font-semibold">{r.order}</span>
                      <span className="text-muted">{r.customer}</span>
                    </td>
                    <td className={cn(td, "max-w-80 break-words")}>{r.reason}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{formatInr(r.amountPaise)}</td>
                    <td className={td}>
                      <Pill tone={r.status === "DECLINED" ? "off" : "plain"}>{words(r.status)}</Pill>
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
