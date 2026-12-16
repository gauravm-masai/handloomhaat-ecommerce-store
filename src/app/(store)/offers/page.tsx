import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { ButtonLink } from "@/components/ui/Button";
import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { Container } from "@/components/ui/Container";
import { formatDayShort } from "@/lib/dates";
import { formatInr } from "@/lib/money";
import { getShopperId } from "@/lib/session";
import { getBagBenefits } from "@/modules/checkout/service";
import { collectionHref, LISTING_PATH } from "@/modules/content/links";
import { getStrings, type Strings } from "@/modules/content/strings";
import { listOffers, type OfferCard } from "@/modules/offers/service";

// Offers depend on who is asking and on today's date, so this is read on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Offers" };

const percent = (bps: number) => String(bps / 100);

function benefitText(s: Strings, o: OfferCard) {
  const main = o.kind === "PERCENT" ? s.text("offers.percent", { percent: percent(o.percentBps ?? 0) }) : s.text("offers.fixed", { amount: formatInr(o.amountPaise ?? 0) });
  return o.maxDiscountPaise ? `${main}. ${s.text("offers.cap", { amount: formatInr(o.maxDiscountPaise) })}` : main;
}

export default async function OffersPage() {
  const customerId = await getShopperId();
  const [s, offers, bag] = await Promise.all([getStrings(), listOffers(customerId), customerId ? getBagBenefits(customerId) : Promise.resolve(null)]);
  const row = "flex justify-between gap-4";

  return (
    <Container className="pb-16">
      <Breadcrumb label={s.text("offers.crumb.label")} items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("offers.crumb") }]} />
      <h1 className="type-page-title text-peacock">{s.text("offers.title")}</h1>
      <p className="type-body measure mt-2">{s.text("offers.intro")}</p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1.55fr)_minmax(20rem,1fr)] lg:items-start">
        <section aria-labelledby="offers-list">
          <h2 id="offers-list" className="sr-only">
            {s.text("offers.list")}
          </h2>
          {offers.length === 0 ? (
            <div className="rounded-panel bg-parchment p-6">
              <p className="type-body font-semibold">{s.text("offers.empty.heading")}</p>
              <p className="type-body mt-1">{s.text("offers.empty.body")}</p>
              <ButtonLink href={LISTING_PATH} className="mt-4">
                {s.text("offers.empty.cta")}
              </ButtonLink>
            </div>
          ) : (
            <ul className="flex flex-col">
              {offers.map((o) => {
                const winning = bag?.view.winner?.name === o.name && bag.view.winner.savingPaise > 0;
                return (
                  <li key={o.id} className="grid grid-cols-[6rem_1fr] gap-4 border-t border-gold py-6 sm:grid-cols-[8rem_1fr] sm:gap-5">
                    <div className="relative aspect-[4/5] overflow-hidden rounded-control bg-sage">
                      {o.pieces[0]?.image ? <Image src={o.pieces[0].image.url} srcSet={o.pieces[0].image.srcSet} alt="" fill sizes="8rem" className="object-cover" /> : null}
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="type-label font-semibold uppercase tracking-wider text-madder">
                        {o.code ? s.text("offers.code", { code: o.code }) : s.text("offers.automatic")}
                        {o.audience === "MEMBERS" ? ` · ${o.minTier ? s.text("offers.tierOnly", { tier: s.text(`membership.tier.${o.minTier}`) }) : s.text("offers.membersOnly")}` : ""}
                      </p>
                      <h3 className="type-section text-peacock">{o.name}</h3>
                      <p className="type-body font-semibold">{benefitText(s, o)}</p>
                      <ul className="type-label list-disc pl-5 text-muted">
                        {o.minSpendPaise > 0 ? <li>{s.text("offers.min", { amount: formatInr(o.minSpendPaise) })}</li> : null}
                        <li>{o.coversAll ? s.text("offers.covers.all") : o.collections.length > 0 ? s.text("offers.covers.collections", { names: o.collections.map((c) => c.name).join(", ") }) : s.text("offers.covers.some")}</li>
                        <li>{s.text("offers.excludes")}</li>
                        <li>{s.text("offers.dates", { from: formatDayShort(o.startsAt), to: formatDayShort(new Date(o.endsAt.getTime() - 1)) })}</li>
                      </ul>
                      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
                        {!o.code ? (
                          <p className="type-body font-semibold text-peacock">{winning ? s.text("offers.applied") : bag ? s.text("offers.notApplied") : s.text("offers.autoNote")}</p>
                        ) : (
                          <p className="type-body text-muted">{s.text("offers.enterAtCheckout")}</p>
                        )}
                        <Link href={o.collections.length === 1 ? collectionHref(o.collections[0].slug) : (o.pieces[0]?.href ?? LISTING_PATH)} className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                          {s.text("offers.view")}
                        </Link>
                      </div>
                      {o.pieces.length > 1 ? (
                        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                          {o.pieces.map((p) => (
                            <li key={p.href}>
                              <Link href={p.href} className="type-label text-peacock underline underline-offset-4">
                                {p.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside aria-labelledby="bag-title" className="rounded-panel border-t-2 border-gold bg-parchment p-6">
          <h2 id="bag-title" className="type-section text-peacock">
            {s.text("offers.bag.title")}
          </h2>
          {!customerId ? (
            <>
              <p className="type-body mt-2">{s.text("offers.bag.guest")}</p>
              <ButtonLink href="/login?next=/offers" className="mt-4">
                {s.text("offers.bag.signin")}
              </ButtonLink>
            </>
          ) : !bag ? (
            <>
              <p className="type-body mt-2">{s.text("offers.bag.empty")}</p>
              <ButtonLink href={LISTING_PATH} variant="secondary" className="mt-4">
                {s.text("offers.empty.cta")}
              </ButtonLink>
            </>
          ) : (
            <>
              <ul className="mt-3 flex flex-col divide-y divide-sage">
                {bag.lines.map((l, i) => (
                  <li key={i} className={`${row} type-body py-2`}>
                    <span>
                      {l.name} <span className="type-label text-muted">{s.text("offers.bag.qty", { n: l.quantity })}</span>
                    </span>
                    <span className="tabular-nums">{formatInr(l.totalPaise)}</span>
                  </li>
                ))}
              </ul>
              <dl className="type-body mt-3 flex flex-col gap-2 border-t border-gold pt-3" aria-live="polite">
                <div className={row}>
                  <dt>{s.text("offers.bag.gross")}</dt>
                  <dd className="tabular-nums">{formatInr(bag.view.grossPaise)}</dd>
                </div>
                <div className={row}>
                  <dt>{bag.view.winner ? s.text("offers.bag.discount", { name: bag.view.winner.name }) : s.text("offers.bag.noOffer")}</dt>
                  <dd className="tabular-nums">−{formatInr(bag.view.discountPaise)}</dd>
                </div>
                <div className={row}>
                  <dt>{s.text("offers.bag.delivery")}</dt>
                  <dd>{s.text("offers.bag.free")}</dd>
                </div>
                <div className={`${row} border-t border-field-border pt-2 font-semibold`}>
                  <dt>{s.text("offers.bag.payable")}</dt>
                  <dd className="tabular-nums">{formatInr(bag.view.payablePaise)}</dd>
                </div>
              </dl>
              <p className="type-label mt-3 text-muted">{s.text("offers.bag.note")}</p>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <ButtonLink href="/checkout">{s.text("offers.bag.checkout")}</ButtonLink>
                {!bag.view.member ? (
                  <Link href="/membership" className="type-body text-peacock underline underline-offset-4">
                    {s.text("offers.bag.join")}
                  </Link>
                ) : null}
              </div>
            </>
          )}
        </aside>
      </div>
    </Container>
  );
}
