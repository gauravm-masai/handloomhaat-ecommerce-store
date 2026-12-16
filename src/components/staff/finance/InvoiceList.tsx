import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import type { listInvoices } from "@/modules/finance/records";
import { PageLinks } from "../support/PageLinks";
import { PageHeading, Panel, td, th } from "../ui";

type Props = Awaited<ReturnType<typeof listInvoices>>;

export function InvoiceList({ filter, rows, total, pages }: Props) {
  const href = (page: number) => `?${new URLSearchParams({ q: filter.search, page: String(page) })}`;

  return (
    <>
      <PageHeading title="Invoices" />
      <Panel>
        <form method="get" key={href(1)} className="flex flex-wrap items-end gap-3 p-4">
          <Field label="Search invoice, order or customer" name="q" type="search" defaultValue={filter.search} />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">No invoices match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Invoices, newest first</caption>
              <thead className="bg-sage">
                <tr>
                  {["Invoice", "Order and customer", "Included GST", "Payable"].map((h, i) => (
                    <th key={h} scope="col" className={cn(th, i > 1 && "text-right")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.number} className="border-t border-parchment">
                    <td className={td}>
                      <Link href={`/internal/finance/invoices/${i.orderId}`} className="block font-semibold text-action underline underline-offset-4">
                        {i.number}
                      </Link>
                      <span className="text-muted">{i.issuedLabel}</span>
                    </td>
                    <td className={td}>
                      <span className="block font-semibold">{i.order}</span>
                      <span className="text-muted">{i.customer}</span>
                    </td>
                    <td className={cn(td, "text-right tabular-nums")}>{formatInr(i.taxPaise)}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{formatInr(i.totalPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PageLinks page={filter.page} pages={pages} total={total} noun="invoice" href={href} />
      </Panel>
    </>
  );
}
