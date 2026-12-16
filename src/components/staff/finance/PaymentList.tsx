import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { PAYMENT_METHODS } from "@/modules/checkout/contracts";
import type { listPaymentAttempts } from "@/modules/finance/records";
import { PAYMENT_STATES } from "@/modules/finance/rules";
import { Select } from "../marketing/shared";
import { METHOD, words } from "../support/labels";
import { PageLinks } from "../support/PageLinks";
import { PageHeading, Panel, Pill, td, th } from "../ui";

type Props = Awaited<ReturnType<typeof listPaymentAttempts>> & { canViewInvoice: boolean };

export function PaymentList({ filter, rows, total, pages, canViewInvoice }: Props) {
  const href = (page: number) => `?${new URLSearchParams({ q: filter.search, state: filter.state, method: filter.method, page: String(page) })}`;

  return (
    <>
      <PageHeading title="Payment attempts" />
      <Panel>
        <form method="get" key={href(1)} className="flex flex-wrap items-end gap-3 p-4">
          <Field label="Search reference, order or customer" name="q" type="search" defaultValue={filter.search} />
          <Select label="Result" name="state" defaultValue={filter.state} options={[{ value: "", label: "All" }, ...PAYMENT_STATES.map((value) => ({ value, label: words(value) }))]} />
          <Select label="Method" name="method" defaultValue={filter.method} options={[{ value: "", label: "All" }, ...PAYMENT_METHODS.map((value) => ({ value, label: METHOD[value] }))]} />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">No payment attempts match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Simulated payment attempts, newest first</caption>
              <thead className="bg-sage">
                <tr>
                  {["Reference", "Order and customer", "Method", "Amount", "Result"].map((h) => (
                    <th key={h} scope="col" className={cn(th, h === "Amount" && "text-right")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="border-t border-parchment">
                    <td className={cn(td, "break-all")}>
                      <span className="block font-semibold">{p.reference}</span>
                      <span className="text-muted">{p.atLabel}</span>
                    </td>
                    <td className={td}>
                      <span className="block font-semibold">{p.order ?? "No order placed"}</span>
                      <span className="block text-muted">{p.customer}</span>
                      {p.invoiceOrderId && canViewInvoice ? (
                        <Link href={`/internal/finance/invoices/${p.invoiceOrderId}`} className="text-action underline underline-offset-4">
                          Invoice
                        </Link>
                      ) : null}
                    </td>
                    <td className={td}>{METHOD[p.method]}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{formatInr(p.amountPaise)}</td>
                    <td className={td}>
                      <Pill tone={p.state === "VERIFIED" ? "plain" : "off"}>{words(p.state)}</Pill>
                      <span className="mt-1 block text-muted">{p.reason}</span>
                      {p.flag ? <span className="mt-1 block text-error">Flagged: {p.flag}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PageLinks page={filter.page} pages={pages} total={total} noun="attempt" href={href} />
      </Panel>
    </>
  );
}
