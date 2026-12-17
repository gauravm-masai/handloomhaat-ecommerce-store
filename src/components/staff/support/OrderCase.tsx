import Link from "next/link";
import type { ReactNode } from "react";
import { formatInr } from "@/lib/money";
import type { StaffOrder } from "@/modules/support/orders";
import { Note, PageHeading, Panel, Pill, textButton } from "../ui";
import { STAGE, STATUS, words } from "./labels";
import { ReturnDecision } from "./ReturnDecision";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel>
      <div className="p-5 break-words">
        <h2 className="type-section mb-3 text-peacock">{title}</h2>
        {children}
      </div>
    </Panel>
  );
}

/** One order as it stands: read only, apart from the decision on a held return. */
export function OrderCase({ order, canDecide }: { order: StaffOrder; canDecide: boolean }) {
  return (
    <>
      <Link href="/internal/support/orders" className={textButton}>
        Back to all orders
      </Link>
      <PageHeading title={order.number} />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Pill>{STAGE[order.stage]}</Pill>
        <Pill>{formatInr(order.totalPaise)}</Pill>
        <p className="type-label text-muted">
          Placed {order.placedLabel} · {order.deliveredLabel ? `delivered ${order.deliveredLabel}` : `expected ${order.etaLabel}`}
        </p>
        {order.replacementFor ? (
          <Link href={`/internal/support/orders/${order.replacementFor.id}`} className={textButton}>
            Replacement for {order.replacementFor.number}
          </Link>
        ) : null}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-6">
          <Section title="Items">
            <ul className="flex flex-col divide-y divide-parchment">
              {order.items.map((i) => (
                <li key={i.id} className="type-body py-3">
                  <p className="font-semibold">
                    {i.name} × {i.quantity} · {i.creditPaise > 0 ? `credit ${formatInr(i.creditPaise)}` : formatInr(i.paidPaise)}
                  </p>
                  <p className="type-label text-muted">
                    {[i.maker, ...i.details, i.customised ? "Made to order, cannot be cancelled" : "Ready piece"].join(" · ")}
                    {i.cancelledQuantity > 0 ? ` · ${i.cancelledQuantity} cancelled` : ""}
                  </p>
                  {i.measurements.length > 0 ? <p className="type-label text-muted">Measurements: {i.measurements.join(", ")}</p> : null}
                  {i.job ? <p className="type-label text-muted">Maker: {i.job.ready ? `ready ${i.job.readyLabel ?? ""}` : `being made, due ${i.job.dueLabel}`}</p> : null}
                  {i.returns.map((r) => (
                    <div key={r.id} className="mt-3 rounded-control border border-field-border p-3">
                      <p className="font-semibold">
                        {r.code} · {words(r.remedy)} · {words(r.reason)}
                      </p>
                      <p className="type-label text-muted">
                        Asked {r.askedLabel} · {r.awaitingReview ? "Waiting for review" : words(r.status)}
                        {r.waiting ? ` · ${r.waiting.overdue ? "Overdue, waiting" : "waiting"} ${r.waiting.label}` : ""}
                      </p>
                      {r.note ? <p className="mt-1 whitespace-pre-wrap">{r.note}</p> : null}
                      {r.photos.map((p) => (
                        <a key={p.id} href={`/api/internal/support/evidence/${p.id}`} target="_blank" rel="noopener noreferrer" className={textButton}>
                          Photo {p.fileName} (opens in a new tab)
                        </a>
                      ))}
                      {r.photos.length === 0 ? <p className="type-label text-muted">No photo was sent.</p> : null}
                      {r.replacement ? (
                        <Link href={`/internal/support/orders/${r.replacement.id}`} className={textButton}>
                          Replacement {r.replacement.number}
                        </Link>
                      ) : null}
                      {r.awaitingReview && canDecide ? <ReturnDecision returnId={r.id} code={r.code} /> : null}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          </Section>
          <Section title="History">
            <ul className="type-label flex flex-col gap-1">
              {order.events.map((e) => (
                <li key={e.id}>
                  {e.atLabel} · {words(e.type)} · {e.by !== "AI_AGENT" ? words(e.by) : ["PAYMENT_VERIFIED", "INVOICE_ISSUED", "REFUND_PREPARED"].includes(e.type) ? "AI finance agent" : "AI support agent"}
                </li>
              ))}
            </ul>
            <div className="mt-3">
              <Note>Packing and shipping run automatically. No one can start or move them by hand.</Note>
            </div>
          </Section>
        </div>

        <div className="flex flex-col gap-6">
          <Section title="Customer">
            {order.customer ? (
              <p className="type-body">
                {order.customer.name}
                <br />
                {order.customer.email}
              </p>
            ) : (
              <p className="type-body text-muted">Your role does not show customer details.</p>
            )}
            {order.delivery ? (
              <p className="type-body mt-2">
                {[order.delivery.recipientName, order.delivery.line1, order.delivery.line2, order.delivery.city, order.delivery.state, order.delivery.pincode].filter(Boolean).join(", ")}
                <br />
                {order.delivery.phone}
              </p>
            ) : null}
          </Section>
          <Section title="Payment and terms">
            {order.payments.length === 0 ? <p className="type-body">No payment was taken for this order.</p> : null}
            {order.payments.map((p) => (
              <p key={p.id} className="type-label">
                {formatInr(p.amountPaise)} · {p.method} · {words(p.outcome)} · {p.atLabel}
                <span className="block text-muted">Reference {p.reference}</span>
              </p>
            ))}
            {order.refunds.map((r) => (
              <p key={r.id} className="type-label mt-2">
                Refund {formatInr(r.amountPaise)} · {words(r.status)}
                <span className="block text-muted">{r.reason}</span>
              </p>
            ))}
            <p className="type-label mt-2 text-muted">
              {[
                order.invoiceNumber ? `Invoice ${order.invoiceNumber}` : "",
                order.gstPercent === null ? "" : `GST ${order.gstPercent}% included`,
                order.returnUntilLabel ? `Returns until ${order.returnUntilLabel}` : "Returns for 7 days after delivery",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </Section>
          <Section title="Tickets">
            {order.tickets.length === 0 ? <p className="type-body text-muted">No tickets are linked.</p> : null}
            {order.tickets.map((t) => (
              <Link key={t.id} href={`/internal/support/tickets/${t.id}`} className={textButton}>
                {t.code} · {t.subject} · {STATUS[t.status]}
              </Link>
            ))}
          </Section>
        </div>
      </div>
    </>
  );
}
