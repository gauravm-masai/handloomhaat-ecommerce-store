import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import type { RefundCase as Case } from "@/modules/finance/refunds";
import type { Balance } from "@/modules/finance/rules";
import { METHOD, words } from "../support/labels";
import { Decision } from "./Decision";
import { Alert, Note, PageHeading, Panel, Pill, td, textButton, th } from "../ui";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel>
      <div className="flex flex-col gap-3 p-5 break-words">
        <h2 className="type-section text-peacock">{title}</h2>
        {children}
      </div>
    </Panel>
  );
}

const COLUMNS = ["Source", "Paid", "Refunded", "Reserved", "Other requests", "This request", "Left"];

function Balances({ name, rows }: { name: string; rows: [string, Balance][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <caption className="type-label py-2 text-left font-semibold">{name}</caption>
        <thead className="bg-sage">
          <tr>
            {COLUMNS.map((h, i) => (
              <th key={h} scope="col" className={cn(th, i > 0 && "text-right")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([source, b]) => (
            <tr key={source} className="border-t border-parchment">
              <th scope="row" className={cn(td, "text-left font-semibold")}>
                {source}
              </th>
              {[b.paid, b.refunded, b.reserved, b.otherRequests, b.thisRequest, b.left].map((paise, i) => (
                <td key={COLUMNS[i + 1]} className={cn(td, "text-right tabular-nums")}>
                  {formatInr(paise)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RefundCase({ refund: r, canViewInvoice }: { refund: Case; canViewInvoice: boolean }) {
  return (
    <>
      <Link href="/internal/finance/refunds" className={textButton}>
        Back to the queue
      </Link>
      <PageHeading title={`${r.code} · ${formatInr(r.amountPaise)}`} action={<Pill tone={r.status === "DECLINED" ? "off" : "plain"}>{words(r.status)}</Pill>} />
      <div className="flex max-w-5xl flex-col gap-4">
        {r.preparedLabel ? (
          <Note>
            Requested {r.askedLabel}. Prepared by the AI Finance Agent, {r.preparedLabel}. Only the Finance Manager approves, declines or pays it.
            {r.preparedAfterDays > 1
              ? ` Preparation took ${r.preparedAfterDays} days because the agent prepares a request only when the one-minute timer runs or someone opens the refund queue, and neither happened sooner. The amounts below are checked again when you decide.`
              : ""}
          </Note>
        ) : null}
        {r.exception ? <Alert>Not prepared: {r.exception}.</Alert> : null}

        <Section title="Proposed refund">
          <p className="type-body font-semibold">
            {formatInr(r.amountPaise)} to be paid back{r.destination ? ` to ${METHOD[r.destination.method]} (payment ${r.destination.reference})` : ", but no successful payment is on record to send it to"}
            {r.couponPaise ? ` · ${formatInr(r.couponPaise)} gift coupon returned separately` : ""}
          </p>
          {r.pointsPaise ? <p className="type-label">Points worth {formatInr(r.pointsPaise)} are handled separately and are never paid as money.</p> : null}
          {r.items.map((i) =>
            i.requested ? (
              <p key={i.id} className="type-label">
                <span className="font-semibold">
                  {i.name} × {i.requested.units}:
                </span>{" "}
                {[
                  `price ${formatInr(i.requested.calculation.merchandisePaise)}`,
                  i.requested.calculation.customisationPaise ? `plus customisation ${formatInr(i.requested.calculation.customisationPaise)}` : "",
                  i.requested.calculation.discountPaise ? `less discount ${formatInr(i.requested.calculation.discountPaise)}` : "",
                  i.requested.calculation.pointsPaise ? `less points ${formatInr(i.requested.calculation.pointsPaise)}` : "",
                  i.requested.calculation.couponPaise ? `less gift coupon ${formatInr(i.requested.calculation.couponPaise)}` : "",
                  `to be paid back ${formatInr(i.requested.calculation.moneyPaise)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null,
          )}
          {r.proof.cancelled && (r.couponPaise || r.pointsPaise) ? (
            <p className="type-label">Gift coupon value and unexpired points went back when the line was cancelled. Only the money is still to be paid.</p>
          ) : null}
        </Section>

        {r.questions.length ? (
          <Section title="Questions to Customer Support">
            <ul className="flex flex-col gap-3">
              {r.questions.map((q) => (
                <li key={q.id} className="type-label">
                  <span className="block font-semibold">{q.question}</span>
                  <span className="block text-muted">
                    Asked by {q.askedBy}, {q.askedLabel}
                  </span>
                  <span className="block">{q.answer ? `${q.answer.by}, ${q.answer.atLabel}: ${q.answer.text}` : "Waiting for an answer."}</span>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Decision
          key={r.version}
          refundId={r.id}
          version={r.version}
          status={r.status}
          proven={r.proof.proven}
          waiting={r.questions.some((q) => !q.answer)}
          reference={r.payoutReference}
          lastFailed={r.status === "PENDING_REVIEW" && r.attempts.at(-1)?.outcome === "FAILURE"}
          amount={formatInr(r.amountPaise)}
        />

        <Section title="Request">
          <p className="type-body">{r.reason}</p>
          <p className="type-label text-muted">
            {r.order.number} · {r.order.customer} · ordered {r.order.placedLabel} · {r.ticket ? `ticket ${r.ticket} · ` : ""}asked {r.askedLabel}
          </p>
        </Section>

        <Section title="Proof">
          <p className="type-body font-semibold">{r.proof.summary}</p>
          {r.proof.proven ? null : <p className="type-label text-error">This is not enough evidence to approve a refund.</p>}
          {r.proof.note ? <p className="type-label">Customer wrote: {r.proof.note}</p> : null}
          {r.proof.photos.map((p) => (
            <a key={p.id} href={`/api/internal/finance/evidence/${p.id}`} target="_blank" rel="noreferrer" className={textButton}>
              Photo: {p.fileName}
              {p.added ? " (added since your question)" : ""}
            </a>
          ))}
        </Section>

        <Section title="Order lines">
          <ul className="flex flex-col gap-2">
            {r.items.map((i) => (
              <li key={i.id} className="type-label">
                <span className="font-semibold">
                  {i.name} × {i.quantity}
                </span>
                {i.requested ? ` · ${i.requested.units} ${i.requested.units === 1 ? "unit" : "units"} in this request` : " · not in this request"}
                <span className="block text-muted">
                  {[
                    `paid ${formatInr(i.paidPaise)}`,
                    i.creditPaise ? `exchange credit ${formatInr(i.creditPaise)}` : "",
                    i.couponPaise ? `gift coupon ${formatInr(i.couponPaise)}` : "",
                    i.pointsPaise ? `points ${formatInr(i.pointsPaise)}` : "",
                    i.discountPaise ? `discount ${formatInr(i.discountPaise)}` : "",
                    i.feesPaise ? `customisation ${formatInr(i.feesPaise)}` : "",
                    i.cancelledQuantity ? `${i.cancelledQuantity} cancelled` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Balances by source">
          {r.items.map((i) =>
            i.requested ? (
              <Balances
                key={i.id}
                name={i.name}
                rows={[
                  ["Money", i.requested.money],
                  ["Gift coupon", i.requested.coupon],
                  ["Points", i.requested.points],
                ]}
              />
            ) : null,
          )}
          <p className="type-label">
            {r.destination ? `Money goes back to ${METHOD[r.destination.method]}, payment ${r.destination.reference}.` : "No successful money payment is on record."} Gift coupon value goes back to the
            original coupon. Points are never paid as money.
          </p>
        </Section>

        <Section title="Payment attempts and invoice">
          {r.payments.length === 0 ? <p className="type-label">No payment is on record.</p> : null}
          {r.payments.map((p) => (
            <p key={p.id} className="type-label">
              {formatInr(p.amountPaise)} · {METHOD[p.method]} · {words(p.outcome)} · {p.atLabel} · reference {p.reference}
            </p>
          ))}
          {r.invoiceNumber && canViewInvoice ? (
            <Link href={`/internal/finance/invoices/${r.order.id}`} className={textButton}>
              Original invoice {r.invoiceNumber}
            </Link>
          ) : (
            <p className="type-label">{r.invoiceNumber ? `Invoice ${r.invoiceNumber}` : "No invoice is on record."}</p>
          )}
        </Section>

        <Section title="Requests and decisions on this order">
          <ul className="flex flex-col gap-3">
            {r.requests.map((x) => (
              <li key={x.id} className="type-label">
                <span className="font-semibold">
                  {x.current ? (
                    `${x.code} (this request)`
                  ) : (
                    <Link href={`/internal/finance/refunds/${x.id}`} className="text-action underline underline-offset-4">
                      {x.code}
                    </Link>
                  )}{" "}
                  · {formatInr(x.amountPaise)} · {words(x.status)}
                </span>
                <span className="block text-muted">
                  {x.reason} · asked {x.askedLabel}
                </span>
                <span className="block">{x.decision ? `${x.decision.by}, ${x.decision.atLabel}: ${x.decision.note}` : "No decision yet."}</span>
              </li>
            ))}
          </ul>
          {r.attempts.map((a) => (
            <p key={a.id} className="type-label">
              Payout {a.reference} · {words(a.outcome)} · {a.atLabel}
            </p>
          ))}
        </Section>
      </div>
    </>
  );
}
