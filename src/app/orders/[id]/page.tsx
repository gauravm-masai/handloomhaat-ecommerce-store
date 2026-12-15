import type { Metadata } from "next";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { formatInr } from "@/lib/money";
import { getOrder } from "@/modules/checkout/service";
import { getStrings } from "@/modules/content/strings";

// A private page about one order: never shared between shoppers, read on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your order" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const customerId = await getShopperId();
  if (!customerId) redirect(`/login?next=/orders/${id}`);

  // Another shopper's order, or an invented ID, looks exactly like a missing one.
  const [s, order] = await Promise.all([getStrings(), getOrder(customerId, id)]);
  if (!order) notFound();

  const address = (a: { recipientName: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string }) => (
    <address className="type-body not-italic">
      {a.recipientName}
      <br />
      {a.line1}
      {a.line2 ? `, ${a.line2}` : ""}
      <br />
      {a.city}, {a.state} {a.pincode}
      <br />
      {a.phone}
    </address>
  );

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("order.crumb.label")}
        items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("order.crumb", { number: order.number }) }]}
      />
      <h1 className="type-page-title text-peacock">{s.text("order.title")}</h1>
      <p className="type-body mt-2 font-semibold">{s.text("order.number", { number: order.number })}</p>
      <div className="type-body mt-1 text-muted">
        <p>{s.text("order.placed", { date: order.placedLabel })}</p>
        <p>{s.text(`order.status.${order.status}`)}</p>
        <p>{s.text("order.delivery", { date: order.promisedLabel })}</p>
        {order.payment ? <p>{s.text("order.paid", { total: formatInr(order.totalPaise), method: s.text(`checkout.method.${order.payment.method}`) })}</p> : null}
        <p>{s.text("order.email")}</p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
        <section aria-labelledby="order-items">
          <h2 id="order-items" className="type-section text-peacock">
            {s.text("order.items")}
          </h2>
          <ul className="mt-3 flex flex-col divide-y divide-sage border-y border-sage">
            {order.lines.map((l, i) => (
              <li key={i} className="grid grid-cols-[5rem_1fr] gap-4 py-4">
                <div className="relative aspect-[4/5] overflow-hidden rounded-control bg-sage">
                  {l.imageUrl ? <Image src={l.imageUrl} alt="" fill sizes="5rem" className="object-cover" /> : null}
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex justify-between gap-3">
                    <p className="type-body font-semibold">{l.name}</p>
                    <p className="type-body font-semibold tabular-nums">{formatInr(l.totalPaise)}</p>
                  </div>
                  <p className="type-label text-muted">
                    {[l.colour, l.size, l.stitching, l.customColour, s.text("checkout.summary.qty", { n: l.quantity })].filter(Boolean).join(" · ")}
                  </p>
                  {l.measurements ? (
                    <div className="type-label mt-1">
                      <p className="font-semibold">{s.text("order.measurements")}</p>
                      <ul className="mt-1 grid gap-x-6 gap-y-0.5 text-muted sm:grid-cols-2">
                        {l.measurements.map((m) => (
                          <li key={m.key}>
                            {s.text(`checkout.m.${m.key}`)}: {m.inches}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <aside className="flex flex-col gap-5 rounded-panel bg-parchment p-5">
          <dl className="type-body flex flex-col gap-2">
            <div className="flex justify-between gap-4 font-semibold">
              <dt>{s.text("order.total")}</dt>
              <dd className="tabular-nums">{formatInr(order.totalPaise)}</dd>
            </div>
          </dl>
          <p className="type-label -mt-3 text-muted">{s.text("order.tax", { tax: formatInr(order.taxPaise) })}</p>
          <div>
            <h2 className="type-body font-semibold">{s.text("order.ship")}</h2>
            {address(order.delivery)}
          </div>
          <div>
            <h2 className="type-body font-semibold">{s.text("order.bill")}</h2>
            {order.billing ? address(order.billing) : <p className="type-body">{s.text("order.bill.same")}</p>}
          </div>
          {order.gift.wrap ? (
            <div className="type-body">
              <h2 className="font-semibold">{s.text("order.gift")}</h2>
              <p>{s.text("order.gift.wrap")}</p>
              {order.gift.hidePrices ? <p>{s.text("order.gift.hide")}</p> : null}
              {order.gift.message ? <p>{s.text("order.gift.message", { message: order.gift.message })}</p> : null}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-3">
            {order.invoiceNumber ? (
              <ButtonLink href={`/orders/${order.id}/invoice`} variant="secondary">
                {s.text("order.invoice")}
              </ButtonLink>
            ) : null}
            <ButtonLink href={s.link("pdp.back.fallback").href}>{s.text("order.continue")}</ButtonLink>
          </div>
        </aside>
      </div>
    </Container>
  );
}
