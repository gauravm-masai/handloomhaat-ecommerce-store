import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckoutProgress } from "@/components/checkout/CheckoutProgress";
import { PlacedNotice } from "@/components/checkout/PlacedNotice";
import { progressLabels } from "@/components/checkout/progress-labels";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { ButtonLink } from "@/components/ui/Button";
import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { Container } from "@/components/ui/Container";
import { formatInr } from "@/lib/money";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { getTracking } from "@/modules/orders/service";

// A private page about one order: never shared between shoppers, read on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Order confirmation" };

/**
 * What the shopper sees after paying: the order, where it is going, how it was
 * paid and the gifting chosen. The "thank you" line shows once (see PlacedNotice);
 * the page itself can be opened again from the order list's links or the email.
 */
export default async function ConfirmationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const [{ id }, { placed }] = await Promise.all([params, searchParams]);
  const customerId = await getShopperId();
  if (!customerId) redirect(`/login?next=/checkout/confirmation/${id}`);

  // Another shopper's order, or an invented ID, looks exactly like a missing one.
  const [s, order] = await Promise.all([getStrings(), getTracking(customerId, id)]);
  if (!order) notFound();

  const shop = s.link("pdp.back.fallback");
  const method = order.payment ? s.text(`checkout.method.${order.payment.method}`) : "";
  const d = order.delivery;
  const row = "flex justify-between gap-4";

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("checkout.crumb.label")}
        items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("confirm.crumb") }]}
      />
      <CheckoutProgress labels={progressLabels(s)} current={3} complete />
      <PlacedNotice show={placed === "1"} message={s.text("after.placed.notice", { number: order.number })} />

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="type-label font-semibold uppercase tracking-wider text-madder">{s.text("confirm.title")}</p>
          <h1 className="type-page-title text-peacock">{s.text("confirm.heading", { number: order.number })}</h1>
          <p className="type-body mt-1">{s.text("confirm.eta", { date: order.etaLabel })}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={shop.href}>{s.text("confirm.continue")}</ButtonLink>
          <ButtonLink href={`/account/orders/${order.id}`} variant="secondary">
            {s.text("confirm.track")}
          </ButtonLink>
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(18rem,1fr)] lg:items-start">
        <section aria-labelledby="confirm-items" className="rounded-panel border border-sage p-6">
          <h2 id="confirm-items" className="type-section text-peacock">
            {s.text("confirm.items")}
          </h2>
          <ul className="mt-3 flex flex-col divide-y divide-sage">
            {order.lines.map((l) => (
              <li key={l.id} className="grid grid-cols-[4.5rem_1fr_auto] gap-4 py-4">
                <div className="relative aspect-[4/5] overflow-hidden rounded-control bg-sage">
                  {l.imageUrl ? <Image src={l.imageUrl} srcSet={l.imageSrcSet} alt="" fill sizes="4.5rem" className="object-cover" /> : null}
                </div>
                <div className="min-w-0">
                  <p className="type-label font-semibold uppercase tracking-wider text-madder">
                    {l.weave} · {l.state}
                  </p>
                  <p className="type-body font-semibold">{l.name}</p>
                  <p className="type-label text-muted">{[...l.details, s.text("after.line.qty", { n: l.quantity })].join(" · ")}</p>
                </div>
                <p className="type-body font-semibold tabular-nums">{formatInr(l.amountPaise)}</p>
              </li>
            ))}
          </ul>
          <p className="type-body measure mt-4 text-muted">
            <span className="font-semibold text-ink">{s.text("confirm.next")}. </span>
            {s.text("confirm.next.body")}
          </p>
        </section>

        <aside className="flex flex-col gap-5">
          <section aria-labelledby="confirm-summary" className="rounded-panel border-t-2 border-gold bg-parchment p-6">
            <h2 id="confirm-summary" className="type-section text-peacock">
              {s.text("after.summary.title")}
            </h2>
            <p className="type-label mt-1 text-muted">{s.text("after.summary.meta", { number: order.number, date: order.placedLabel })}</p>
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
                <dt>{s.text(order.payment ? "after.summary.totalPaid" : "after.summary.totalOrder")}</dt>
                <dd className="tabular-nums">{formatInr(order.summary.totalPaise)}</dd>
              </div>
            </dl>
            <p className="type-label mt-3 text-muted">{s.text("after.summary.tax", { tax: formatInr(order.summary.taxPaise) })}</p>
            {order.invoiceNumber ? (
              <Link href={`/account/orders/${order.id}/invoice`} className="type-body mt-3 inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                {s.text("after.summary.invoice")}
              </Link>
            ) : null}
          </section>

          <section aria-labelledby="confirm-address">
            <h2 id="confirm-address" className="type-body font-semibold">
              {s.text("confirm.address")}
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

          <section aria-labelledby="confirm-payment">
            <h2 id="confirm-payment" className="type-body font-semibold">
              {s.text("confirm.payment")}
            </h2>
            <p className="type-body">
              {order.payment ? s.text("confirm.payment.paid", { method, amount: formatInr(order.summary.totalPaise) }) : s.text("confirm.payment.none")}
            </p>
          </section>

          <section aria-labelledby="confirm-gift">
            <h2 id="confirm-gift" className="type-body font-semibold">
              {s.text("confirm.gift.heading")}
            </h2>
            {order.gift.wrap ? (
              <ul className="type-body flex flex-col gap-1">
                <li>{s.text("order.gift.wrap")}</li>
                {order.gift.message ? <li className="break-words">{s.text("order.gift.message", { message: order.gift.message })}</li> : null}
                {order.gift.hidePrices ? <li>{s.text("order.gift.hide")}</li> : null}
              </ul>
            ) : (
              <p className="type-body text-muted">{s.text("confirm.gift.none")}</p>
            )}
          </section>
        </aside>
      </div>
    </Container>
  );
}
