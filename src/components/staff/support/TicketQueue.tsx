import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import type { listQueue } from "@/modules/support/staff";
import { Select } from "../marketing/shared";
import { PageHeading, Panel, Pill, td, textButton, th } from "../ui";
import { CATEGORY, PRIORITY, STATUS } from "./labels";

type Props = Awaited<ReturnType<typeof listQueue>>;

const options = (all: Record<string, string>) => Object.entries(all).map(([value, label]) => ({ value, label }));

export function TicketQueue({ filter, counts, rows, total, pages }: Props) {
  const href = (page: number) => `?${new URLSearchParams({ q: filter.search, priority: filter.priority, status: filter.status, owner: filter.owner, page: String(page) })}`;

  return (
    <>
      <PageHeading title="Support queue" />
      <dl className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          ["Unassigned", counts.unassigned],
          ["Open high priority", counts.high],
          ["My open tickets", counts.mine],
        ].map(([name, count]) => (
          <div key={name} className="rounded-panel bg-sage p-5">
            <dt className="type-label text-peacock">{name}</dt>
            <dd className="type-page-title text-peacock">{count}</dd>
          </div>
        ))}
      </dl>
      <Panel>
        <form method="get" key={href(1)} className="flex flex-wrap items-end gap-3 p-4">
          <Field label="Search ticket, order, customer or subject" name="q" type="search" defaultValue={filter.search} />
          <Select label="Priority" name="priority" defaultValue={filter.priority} options={[{ value: "", label: "All priorities" }, ...options(PRIORITY)]} />
          <Select label="Status" name="status" defaultValue={filter.status} options={[{ value: "open", label: "All open" }, ...options(STATUS), { value: "all", label: "All statuses" }]} />
          <Select label="Owner" name="owner" defaultValue={filter.owner} options={[{ value: "all", label: "Anyone" }, { value: "unassigned", label: "Unassigned" }, { value: "mine", label: "Mine" }]} />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">No tickets match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Support tickets, high priority first, then the longest waiting</caption>
              <thead className="bg-sage">
                <tr>
                  {["Ticket", "Customer", "Priority", "Status", "Owner"].map((h) => (
                    <th key={h} scope="col" className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} className="border-t border-parchment">
                    <td className={td}>
                      <Link href={`/internal/support/tickets/${t.id}`} className="block font-semibold break-words text-action underline underline-offset-4">
                        {t.subject}
                      </Link>
                      <span className="text-muted">{[t.code, CATEGORY[t.category], t.order, t.createdLabel].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className={td}>{t.customer}</td>
                    <td className={td}>
                      <Pill tone={t.priority === "HIGH" ? "off" : "plain"}>{PRIORITY[t.priority]}</Pill>
                    </td>
                    <td className={td}>
                      <Pill>{STATUS[t.status]}</Pill>
                    </td>
                    <td className={td}>{t.owner || "Unassigned"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-parchment px-4 py-3">
          <p className="type-label text-muted">
            {total} {total === 1 ? "ticket" : "tickets"} · page {filter.page} of {pages}
          </p>
          <div className="flex gap-4">
            {filter.page > 1 ? (
              <Link href={href(filter.page - 1)} className={textButton}>
                Previous
              </Link>
            ) : null}
            {filter.page < pages ? (
              <Link href={href(filter.page + 1)} className={textButton}>
                Next
              </Link>
            ) : null}
          </div>
        </nav>
      </Panel>
    </>
  );
}
