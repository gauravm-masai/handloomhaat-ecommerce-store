import type { ReactNode } from "react";
import { formatInr } from "@/lib/money";
import type { InvoiceView } from "@/modules/checkout/service";
import type { getStrings } from "@/modules/content/strings";

type Props = { invoice: InvoiceView; strings: Awaited<ReturnType<typeof getStrings>>; actions: ReactNode };

/** An issued invoice, drawn from its saved record. The buyer and Finance see the same document. */
export function InvoiceDocument({ invoice, strings: s, actions }: Props) {
  const party = (a: (typeof invoice)["billTo"]) => (
    <address className="type-body not-italic">
      {a.recipientName}
      <br />
      {a.line1}
      {a.line2 ? `, ${a.line2}` : ""}
      <br />
      {a.city}, {a.state} {a.pincode}
    </address>
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="type-page-title text-peacock">{s.text("invoice.title")}</h1>
          <p className="type-body mt-1 font-semibold">{s.text("invoice.number", { number: invoice.invoiceNumber })}</p>
          <p className="type-label text-muted">
            {s.text("invoice.order", { number: invoice.orderNumber })} · {s.text("invoice.date", { date: invoice.issuedLabel })}
          </p>
        </div>
        {actions}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <h2 className="type-body font-semibold">{s.text("invoice.billTo")}</h2>
          {party(invoice.billTo)}
        </div>
        <div>
          <h2 className="type-body font-semibold">{s.text("invoice.shipTo")}</h2>
          {party(invoice.shipTo)}
        </div>
      </div>

      <div className="mt-6 overflow-x-auto">
        <table className="type-body w-full min-w-[34rem] border-collapse text-left">
          <thead>
            <tr className="border-b border-gold">
              <th className="py-2 pr-3 font-semibold">{s.text("invoice.col.item")}</th>
              <th className="px-3 py-2 text-right font-semibold">{s.text("invoice.col.qty")}</th>
              <th className="px-3 py-2 text-right font-semibold">{s.text("invoice.col.price")}</th>
              <th className="px-3 py-2 text-right font-semibold">{s.text("invoice.col.fees")}</th>
              <th className="py-2 pl-3 text-right font-semibold">{s.text("invoice.col.total")}</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((l, i) => (
              <tr key={i} className="border-b border-sage align-top">
                <td className="py-3 pr-3">
                  <p className="font-semibold">{l.name}</p>
                  <p className="type-label text-muted">{[l.colour, l.size].filter(Boolean).join(" · ")}</p>
                  {l.stitching ? <p className="type-label text-muted">{s.text("invoice.stitching", { amount: formatInr(l.stitchingPaise) })}: {l.stitching}</p> : null}
                  {l.customColour ? <p className="type-label text-muted">{s.text("invoice.colour", { colour: l.customColour, amount: formatInr(l.colourPaise) })}</p> : null}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{l.quantity}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatInr(l.unitBasePaise)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatInr(l.stitchingPaise + l.colourPaise)}</td>
                <td className="py-3 pl-3 text-right font-semibold tabular-nums">{formatInr(l.totalPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="type-body ml-auto mt-4 flex max-w-xs flex-col gap-2">
        <div className="flex justify-between gap-4">
          <dt>{s.text("invoice.gross")}</dt>
          <dd className="tabular-nums">{formatInr(invoice.totals.grossPaise)}</dd>
        </div>
        {invoice.totals.discountPaise > 0 ? (
          <div className="flex justify-between gap-4">
            <dt>{invoice.totals.offerName ? s.text("benefit.summary.offerNamed", { name: invoice.totals.offerName }) : s.text("benefit.summary.offer")}</dt>
            <dd className="tabular-nums">−{formatInr(invoice.totals.discountPaise)}</dd>
          </div>
        ) : null}
        {invoice.totals.pointsPaise > 0 ? (
          <div className="flex justify-between gap-4">
            <dt>{s.text("invoice.points", { points: invoice.totals.pointsUsed })}</dt>
            <dd className="tabular-nums">−{formatInr(invoice.totals.pointsPaise)}</dd>
          </div>
        ) : null}
        {invoice.totals.couponPaise > 0 ? (
          <div className="flex justify-between gap-4">
            <dt>{s.text("benefit.summary.gift")}</dt>
            <dd className="tabular-nums">−{formatInr(invoice.totals.couponPaise)}</dd>
          </div>
        ) : null}
        {invoice.totals.exchangeCreditPaise > 0 ? (
          <div className="flex justify-between gap-4">
            <dt>{s.text("invoice.exchangeCredit")}</dt>
            <dd className="tabular-nums">−{formatInr(invoice.totals.exchangeCreditPaise)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-4">
          <dt>{s.text("invoice.delivery")}</dt>
          <dd>{s.text("invoice.free")}</dd>
        </div>
        <div className="flex justify-between gap-4 border-t border-gold pt-2 font-semibold">
          <dt>{s.text("invoice.total")}</dt>
          <dd className="tabular-nums">{formatInr(invoice.totalPaise)}</dd>
        </div>
      </dl>
      <p className="type-label mt-4 text-muted">
        {s.text("invoice.gst", { rate: invoice.gstBps / 100, tax: formatInr(invoice.taxPaise) })} {s.text("invoice.taxBase", { base: formatInr(invoice.totals.taxBasePaise) })}
      </p>
      <p className="type-label mt-1 text-muted">
        {invoice.payment
          ? s.text("invoice.payment", { method: s.text(`checkout.method.${invoice.payment.method}`), reference: invoice.payment.reference })
          : s.text("invoice.nothingToPay")}
      </p>
    </>
  );
}
