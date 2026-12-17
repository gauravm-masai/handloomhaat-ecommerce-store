import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LiveOrder } from "@/components/orders/LiveOrder";
import { OrderPicker } from "@/components/orders/OrderPicker";
import { Progress } from "@/components/orders/Progress";
import { TrackItems, type ItemView } from "@/components/orders/TrackItems";
import { ButtonLink } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { getTracking, listOrders, type TrackedLine } from "@/modules/orders/service";

// A private page about one order: never shared between shoppers, read on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Track your order" };

const RECENT_ORDERS = 5;

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const [{ id }, { placed }] = await Promise.all([params, searchParams]);
  const customerId = await getShopperId();
  if (!customerId) redirect(`/login?next=/account/orders/${id}`);

  // Another shopper's order, or an invented ID, looks exactly like a missing one.
  const [s, order, choices] = await Promise.all([getStrings(), getTracking(customerId, id), listOrders(customerId)]);
  if (!order) notFound();

  const stage = (key: string) => s.text(`after.stage.${key}`);
  // A compact selector: the few newest orders (and this one, if it is older), not the whole history.
  const recent = choices.slice(0, RECENT_ORDERS);
  const shortlist = recent.some((c) => c.id === order.id) ? recent : [...recent, ...choices.filter((c) => c.id === order.id)];
  const method = order.payment ? s.text(`checkout.method.${order.payment.method}`) : "";
  const cancelled = order.stage === "CANCELLED";
  const waiting = order.stage === "BEING_MADE";

  const refundCopy = (l: TrackedLine) =>
    l.refund
      ? {
          title: s.text(`after.refund.${l.refund.status}`),
          body: [
            l.refund.status === "COMPLETED"
              ? s.text("after.refund.completed", { amount: formatInr(l.refund.amountPaise), method })
              : l.refund.status === "DECLINED"
                ? s.text("after.refund.declined")
                : s.text("after.refund.expected", { amount: formatInr(l.refund.amountPaise), method }),
            s.text("after.refund.code", { code: l.refund.code }),
            l.refund.status === "COMPLETED" && l.refund.reference ? s.text("after.refund.reference", { reference: l.refund.reference }) : "",
          ]
            .filter(Boolean)
            .join(" "),
        }
      : null;

  const items: ItemView[] = order.lines.map((l) => ({
    id: l.id,
    name: l.name,
    eyebrow: `${l.weave} · ${l.state}`,
    details: l.details.join(" · "),
    passport: l.passport.map(([key, value]) => ({ label: s.text(`pdp.passport.${key}`), value })),
    measurements: l.measurements ? l.measurements.map((m) => ({ label: s.text(`checkout.m.${m.key}`), value: m.inches })) : null,
    amountPaise: l.amountPaise,
    listPaise: l.listPaise,
    deductions: l.deductions.map((d) => ({ label: s.text(`after.line.deduct.${d.kind}`), paise: d.paise })),
    quantityLabel: s.text("after.line.qty", { n: l.quantity }),
    imageUrl: l.imageUrl,
    badge: l.cancelled ? s.text("after.line.cancelled") : waiting && !l.customised ? s.text("after.line.waiting") : stage(order.stage),
    cancelled: l.cancelled,
    fixed: l.customised && !l.cancelled && order.stage !== "DELIVERED",
    cancelBlock: l.cancelBlock,
    refund: refundCopy(l),
    helpHref: `/help?order=${order.id}&line=${l.id}`,
    // After the 7 days the button changes to what is still possible: asking support to review.
    returnLink: l.returnAction
      ? { href: `/account/returns?order=${order.id}&line=${l.id}`, label: s.text(l.returnAction === "VIEW" ? "after.line.returnView" : l.returnAction === "EXPIRED" ? "after.line.returnExpired" : "after.line.returnStart") }
      : null,
    reviewLink: l.reviewAction
      ? l.reviewAction === "WRITE"
        ? { href: `/reviews/write?item=${l.id}`, label: s.text("reviews.order.write") }
        : { href: `/products/${l.productSlug}/reviews`, label: s.text("reviews.order.view") }
      : null,
  }));

  const headline = cancelled
    ? s.text("after.headline.cancelled")
    : order.deliveredLabel
      ? s.text("after.headline.delivered", { date: order.deliveredLabel })
      : s.text("after.headline.eta", { date: order.etaLabel });
  const d = order.delivery;
  const row = "flex justify-between gap-4";

  return (
    <div>
      {placed === "1" ? (
        <p role="status" className="type-body mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock">
          {s.text("after.placed.notice", { number: order.number })}
        </p>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="type-label font-semibold uppercase tracking-wider text-madder">{s.text("after.track.eyebrow")}</p>
          <h2 className="type-section text-peacock">{s.text("after.track.title")}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-x-4">
          <OrderPicker
            label={s.text("after.track.select")}
            current={order.id}
            options={shortlist.map((c) => ({ id: c.id, label: s.text("after.stage.option", { number: c.number, stage: stage(c.stage) }) }))}
          />
          {choices.length > shortlist.length ? (
            <Link href="/account/orders" className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
              {s.text("after.track.all", { n: choices.length })}
            </Link>
          ) : null}
        </div>
      </div>
      <LiveOrder
        stage={order.stage}
        finished={order.isFinished}
        announcement={s.text("after.live", { number: order.number, stage: stage(order.stage) })}
        offline={s.text("after.offline")}
      />

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(18rem,1fr)] lg:items-start">
        <div className="flex flex-col gap-8">
          <section aria-labelledby="track-status" className="rounded-panel border-t-2 border-peacock bg-sage p-6">
            <p className="type-label font-semibold uppercase tracking-wider text-madder">
              {order.number} / {stage(order.stage)}
            </p>
            <h2 id="track-status" className="type-section mt-1 text-peacock">
              {headline}
            </h2>
            {waiting ? <p className="type-body mt-2">{s.text("after.note.beingMade")}</p> : null}
            {order.stage === "READY" ? <p className="type-body mt-2">{s.text("after.note.ready")}</p> : null}
            {cancelled ? null : <Progress label={s.text("after.track.progress")} steps={order.steps.map((k) => ({ id: k, label: stage(k) }))} current={order.stage} />}
          </section>

          <TrackItems
            orderId={order.id}
            items={items}
            canCancelAll={order.canCancelAll}
            method={method}
            copy={{ ...s.group("after"), passport: s.text("pdp.passport.heading") }}
          />
        </div>

        <aside className="flex flex-col gap-5">
          <section aria-labelledby="track-summary" className="rounded-panel border-t-2 border-gold bg-parchment p-6">
            <h2 id="track-summary" className="type-section text-peacock">
              {s.text("after.summary.title")}
            </h2>
            <p className="type-label mt-1 text-muted">{s.text("after.summary.meta", { number: order.number, date: order.placedLabel })}</p>
            {order.replacementFor ? <p className="type-body mt-2 font-semibold">{s.text("after.summary.replacement", { number: order.replacementFor })}</p> : null}
            <dl className="type-body mt-4 flex flex-col gap-2">
              <div className={row}>
                <dt>{s.text("after.summary.items")}</dt>
                <dd className="tabular-nums">{formatInr(order.summary.subtotalPaise)}</dd>
              </div>
              {order.summary.stitchingPaise > 0 ? (
                <div className={row}>
                  <dt>{s.text("after.summary.stitching")}</dt>
                  <dd className="tabular-nums">{formatInr(order.summary.stitchingPaise)}</dd>
                </div>
              ) : null}
              {order.summary.colourPaise > 0 ? (
                <div className={row}>
                  <dt>{s.text("after.summary.colour")}</dt>
                  <dd className="tabular-nums">{formatInr(order.summary.colourPaise)}</dd>
                </div>
              ) : null}
              {order.summary.discountPaise > 0 ? (
                <div className={row}>
                  <dt>{order.summary.offerName ? s.text("benefit.summary.offerNamed", { name: order.summary.offerName }) : s.text("benefit.summary.offer")}</dt>
                  <dd className="tabular-nums">−{formatInr(order.summary.discountPaise)}</dd>
                </div>
              ) : null}
              {order.summary.pointsPaise > 0 ? (
                <div className={row}>
                  <dt>{s.text("benefit.summary.points")}</dt>
                  <dd className="tabular-nums">−{formatInr(order.summary.pointsPaise)}</dd>
                </div>
              ) : null}
              {order.summary.couponPaise > 0 ? (
                <div className={row}>
                  <dt>{s.text("benefit.summary.gift")}</dt>
                  <dd className="tabular-nums">−{formatInr(order.summary.couponPaise)}</dd>
                </div>
              ) : null}
              <div className={row}>
                <dt>{s.text("after.summary.delivery")}</dt>
                <dd>{s.text("after.summary.free")}</dd>
              </div>
              <div className={`${row} mt-1 border-t border-field-border pt-3 font-semibold`}>
                <dt>{s.text("after.summary.total")}</dt>
                <dd className="tabular-nums">{formatInr(order.summary.totalPaise)}</dd>
              </div>
            </dl>
            <p className="type-label mt-3 text-muted">{s.text("after.summary.tax", { tax: formatInr(order.summary.taxPaise) })}</p>
            {method ? <p className="type-label text-muted">{s.text("after.summary.paid", { method })}</p> : null}
            {order.invoiceNumber ? (
              <Link href={`/account/orders/${order.id}/invoice`} className="type-body mt-3 inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                {s.text("after.summary.invoice")}
              </Link>
            ) : null}
          </section>
          <section aria-labelledby="track-address">
            <h2 id="track-address" className="type-body font-semibold">
              {s.text("after.address.title")}
            </h2>
            <address className="type-body not-italic">
              {d.recipientName}
              <br />
              {d.line1}
              {d.line2 ? `, ${d.line2}` : ""}
              <br />
              {d.city}, {d.state} {d.pincode}
            </address>
          </section>
          <ButtonLink href={`/help?order=${order.id}`}>{s.text("after.ask")}</ButtonLink>
        </aside>
      </div>
    </div>
  );
}
