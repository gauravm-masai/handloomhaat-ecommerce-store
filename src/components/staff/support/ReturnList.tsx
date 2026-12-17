import Link from "next/link";
import { Button } from "@/components/ui/Button";
import type { listStaffReturns } from "@/modules/support/orders";
import { Select } from "../marketing/shared";
import { PageHeading, Panel, Pill, td, th } from "../ui";
import { words } from "./labels";
import { PageLinks } from "./PageLinks";

type Props = Awaited<ReturnType<typeof listStaffReturns>>;

export function ReturnList({ filter, rows, total, pages, awaiting }: Props) {
  const href = (page: number) => `?${new URLSearchParams({ view: filter.view, page: String(page) })}`;

  return (
    <>
      <PageHeading title="Returns" />
      <p className="type-body mb-4">
        {awaiting} waiting for review. Other requests are picked up and received automatically.
      </p>
      <Panel>
        <form method="get" key={href(1)} className="flex flex-wrap items-end gap-3 p-4">
          <Select label="Show" name="view" defaultValue={filter.view} options={[{ value: "review", label: "Waiting for review" }, { value: "all", label: "All requests" }]} />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">Nothing is waiting.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Return and exchange requests</caption>
              <thead className="bg-sage">
                <tr>
                  {["Request", "Customer", "Item", "Remedy", "Progress"].map((h) => (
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
                      <span className="text-muted">{r.askedLabel}</span>
                    </td>
                    <td className={td}>{r.customer}</td>
                    <td className={td}>{r.item}</td>
                    <td className={td}>
                      {words(r.remedy)} · {words(r.reason)}
                    </td>
                    <td className={td}>
                      <Pill tone={r.awaitingReview ? "off" : "plain"}>{r.awaitingReview ? "Waiting for review" : words(r.status)}</Pill>
                      {r.waiting ? (
                        <span className={`type-label mt-1 block ${r.waiting.overdue ? "font-semibold text-madder" : "text-muted"}`}>
                          {r.waiting.overdue ? "Overdue · " : ""}waiting {r.waiting.label}
                        </span>
                      ) : null}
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
