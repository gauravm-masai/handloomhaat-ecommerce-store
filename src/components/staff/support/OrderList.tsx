import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { formatInr } from "@/lib/money";
import type { listStaffOrders } from "@/modules/support/orders";
import { Select } from "../marketing/shared";
import { PageHeading, Panel, Pill, td, th } from "../ui";
import { STAGE, words } from "./labels";
import { PageLinks } from "./PageLinks";

type Props = Awaited<ReturnType<typeof listStaffOrders>>;
const STATUSES = ["PLACED", "PACKED", "SHIPPED", "DELIVERED", "CANCELLED"];

export function OrderList({ filter, rows, total, pages }: Props) {
  const href = (page: number) => `?${new URLSearchParams({ q: filter.search, status: filter.status, page: String(page) })}`;

  return (
    <>
      <PageHeading title="Orders" />
      <Panel>
        <form method="get" key={href(1)} className="flex flex-wrap items-end gap-3 p-4">
          <Field label="Search order number, customer name or email" name="q" type="search" defaultValue={filter.search} />
          <Select label="Shipping" name="status" defaultValue={filter.status} options={[{ value: "", label: "All" }, ...STATUSES.map((value) => ({ value, label: words(value) }))]} />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">No orders match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Orders, newest first</caption>
              <thead className="bg-sage">
                <tr>
                  {["Order", "Customer", "Items", "Stage", "Total"].map((h) => (
                    <th key={h} scope="col" className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} className="border-t border-parchment">
                    <td className={td}>
                      <Link href={`/internal/support/orders/${o.id}`} className="block font-semibold text-action underline underline-offset-4">
                        {o.number}
                      </Link>
                      <span className="text-muted">
                        {o.placedLabel} · expected {o.etaLabel}
                      </span>
                    </td>
                    <td className={td}>{o.customer}</td>
                    <td className={td}>{o.items}</td>
                    <td className={td}>
                      <Pill>{STAGE[o.stage]}</Pill>
                    </td>
                    <td className={td}>{formatInr(o.totalPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PageLinks page={filter.page} pages={pages} total={total} noun="order" href={href} />
      </Panel>
    </>
  );
}
