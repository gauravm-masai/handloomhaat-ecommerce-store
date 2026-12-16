import Link from "next/link";
import type { ReactNode } from "react";
import { formatInr } from "@/lib/money";
import type { TicketFinance } from "@/modules/support/finance";
import type { StaffTicket } from "@/modules/support/staff";
import { Note, PageHeading, Panel, Pill, textButton } from "../ui";
import { CATEGORY, PRIORITY, STATUS, words } from "./labels";
import { TicketActions } from "./TicketActions";
import { FinancePanel } from "./FinancePanel";
import { ResolvePanel } from "./ResolvePanel";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel>
      <div className="p-5">
        <h2 className="type-section mb-3 text-peacock">{title}</h2>
        {children}
      </div>
    </Panel>
  );
}

function Line({ who, at, body, tone = "plain" }: { who: string; at: string; body: string; tone?: "plain" | "customer" | "private" }) {
  const look = { plain: "border-field-border", customer: "border-field-border bg-parchment", private: "border-dashed border-madder" }[tone];
  return (
    <li className={`type-body rounded-control border p-3 break-words whitespace-pre-wrap ${look}`}>
      <span className="type-label block text-muted">
        {who} · {at}
      </span>
      {body}
    </li>
  );
}

const NEXT = {
  QUEUED: "Take the ticket to reply.",
  IN_PROGRESS: "Reply, ask for information or add a note.",
  WAITING_CUSTOMER: "Waiting for the customer to answer.",
  RESOLVED: "Resolved. The customer may rate or reopen it.",
  CLOSED: "Closed.",
} as const;

/** One case: everything about it on one page. */
export function TicketCase({ ticket, finance, canRequestRefund, blockers }: { ticket: StaffTicket; finance: TicketFinance | null; canRequestRefund: boolean; blockers: string[] }) {
  const { order, owner } = ticket;
  return (
    <>
      <Link href="/internal/support/tickets" className={textButton}>
        Back to the queue
      </Link>
      <PageHeading title={`${ticket.code} · ${ticket.subject}`} />
      <div className="mb-6 flex flex-wrap gap-2">
        <Pill tone={ticket.priority === "HIGH" ? "off" : "plain"}>{PRIORITY[ticket.priority]} priority</Pill>
        <Pill>{STATUS[ticket.status]}</Pill>
        <Pill>{CATEGORY[ticket.category]}</Pill>
        <Pill>{owner ? `Owner: ${owner.mine ? "you" : owner.name}` : "Unassigned"}</Pill>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-6">
          <Section title="Conversation on this ticket">
            <ul className="flex flex-col gap-2">
              {ticket.entries.map((m) => (
                <Line
                  key={m.id}
                  who={m.kind === "INTERNAL_NOTE" ? `Private note · ${m.from}` : m.from}
                  at={m.atLabel}
                  body={m.body}
                  tone={m.kind === "INTERNAL_NOTE" ? "private" : m.from === "Customer" ? "customer" : "plain"}
                />
              ))}
            </ul>
            <TicketActions ticketId={ticket.id} open={ticket.open} owner={owner} />
          </Section>
          {ticket.open && owner?.mine ? (
            <Section title="Resolve">
              <ResolvePanel ticketId={ticket.id} blockers={blockers} />
            </Section>
          ) : null}
          {finance ? (
            <Section title="Finance">
              <FinancePanel ticketId={ticket.id} finance={finance} canAct={ticket.open && owner?.mine === true} canRequestRefund={canRequestRefund} />
            </Section>
          ) : null}
          <Section title="Chat before the handoff">
            {ticket.transcript.length === 0 ? (
              <p className="type-body text-muted">The customer opened this ticket without using the chat.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {ticket.transcript.map((m) => (
                  <Line key={m.id} who={m.from === "CUSTOMER" ? "Customer" : "AI support"} at={m.atLabel} body={m.body} tone={m.from === "CUSTOMER" ? "customer" : "plain"} />
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="flex flex-col gap-6">
          <Section title="Why it is here">
            <p className="type-body font-semibold">{ticket.reason}</p>
            <p className="type-body mt-1">Next step: {NEXT[ticket.status]}</p>
            <p className="type-label mt-2 text-muted">Opened {ticket.createdLabel}</p>
            {ticket.ratings.map((r) => (
              <p key={r.interaction} className="type-label mt-1 text-muted">
                Customer rating{r.interaction > 1 ? ` (round ${r.interaction})` : ""}: {r.score}/5
              </p>
            ))}
          </Section>
          <Section title="Customer">
            {ticket.customer ? (
              <p className="type-body break-words">
                {ticket.customer.name}
                <br />
                {ticket.customer.email}
              </p>
            ) : (
              <p className="type-body text-muted">Your role does not show customer details.</p>
            )}
          </Section>
          <Section title="Files">
            {ticket.attachments.length === 0 ? (
              <p className="type-body text-muted">No files attached.</p>
            ) : (
              <ul>
                {ticket.attachments.map((a) => (
                  <li key={a.id}>
                    <a href={`/api/internal/support/attachments/${a.id}`} target="_blank" rel="noopener noreferrer" className={textButton}>
                      {a.fileName} ({Math.ceil(a.sizeBytes / 1024)} KB, opens in a new tab)
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Order">
            {!order ? (
              <p className="type-body text-muted">{ticket.orderNumber || "No order is linked to this ticket."}</p>
            ) : (
              <>
                <Link href={`/internal/support/orders/${order.id}`} className={textButton}>
                  {order.number} · {words(order.status)} · {formatInr(order.totalPaise)}
                </Link>
                <ul className="type-body mt-2 flex flex-col gap-2">
                  {order.items.map((i) => (
                    <li key={i.id}>
                      {i.productName} × {i.quantity}
                      {i.customised ? " · made to order" : ""}
                      {i.cancelledQuantity > 0 ? " · cancelled" : ""}
                      {i.returnRequests.map((r, n) => (
                        <span key={n} className="type-label block text-muted">
                          {words(r.remedy)} requested ({words(r.reason)}) · {words(r.status)}
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
                {order.refunds.map((r) => (
                  <p key={r.id} className="type-label mt-2 text-muted">
                    Refund {formatInr(r.amountPaise)} · {words(r.status)} · {r.reason}
                  </p>
                ))}
                <div className="mt-3">
                  <Note>Only the Human Finance Manager can approve or process a refund.</Note>
                </div>
              </>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
