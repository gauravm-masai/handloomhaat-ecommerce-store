import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import type { listMail } from "@/modules/mail/outbox";
import { PageLinks } from "../support/PageLinks";
import { Note, PageHeading, Panel, Pill } from "../ui";

type Props = Awaited<ReturnType<typeof listMail>>;

/** Simulated emails, newest first. Each message opens in place, so nothing leaves this page. */
export function MailList({ filter, rows, total, pages }: Props) {
  const href = (page: number) => `?${new URLSearchParams({ q: filter.search, page: String(page) })}`;

  return (
    <>
      <PageHeading title="Mail Outbox" />
      <Note>These are simulated emails. Nothing here is sent to a real inbox.</Note>
      <div className="mt-6">
        <Panel>
          <form method="get" key={href(1)} className="flex flex-wrap items-end gap-3 p-4">
            <Field label="Search recipient, subject or type" name="q" type="search" defaultValue={filter.search} />
            <Button type="submit" variant="secondary">
              Apply
            </Button>
          </form>
          {rows.length === 0 ? (
            <p className="type-body p-10 text-center">{filter.search ? "No messages match." : "No messages yet."}</p>
          ) : (
            <ul className="border-t border-parchment">
              {rows.map((m) => (
                <li key={m.id} className="border-b border-parchment last:border-b-0">
                  <details className="group">
                    <summary className="type-label flex min-h-14 cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{m.subject}</span>
                        <span className="block break-all text-muted">To {m.recipient}</span>
                      </span>
                      <Pill>{m.template}</Pill>
                      <span className="text-muted">{m.atLabel}</span>
                    </summary>
                    <pre className="type-label whitespace-pre-wrap break-words bg-sage px-4 py-4 font-sans">{m.body}</pre>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <PageLinks page={filter.page} pages={pages} total={total} noun="message" href={href} />
        </Panel>
      </div>
    </>
  );
}
