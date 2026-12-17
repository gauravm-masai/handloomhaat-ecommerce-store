import type { Metadata } from "next";
import Link from "next/link";
import { AccountShell } from "@/components/account/AccountShell";
import { JoinButton } from "@/components/membership/JoinButton";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { ButtonLink } from "@/components/ui/Button";
import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { Container } from "@/components/ui/Container";
import { ProductCard } from "@/components/ui/ProductCard";
import { formatCalendarDate, formatDay, formatDayShort } from "@/lib/dates";
import { formatInr } from "@/lib/money";
import { formatCount } from "@/lib/number";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { getMembershipPage } from "@/modules/loyalty/service";
import { TIERS, type Tier } from "@/modules/loyalty/rules";
import { filterStatement, hasStatementFilter, readStatementQuery, STATEMENT_KINDS } from "@/modules/loyalty/statement";
import { orderLabel } from "@/modules/checkout/service";
import { pluralise } from "@/lib/plural";
import { getCatalogue, getMemberCatalogue } from "@/modules/storefront/catalogue";

// Private to the shopper: read on every request and never shared between shoppers.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Membership" };

const field = "type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

export default async function MembershipPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = readStatementQuery(await searchParams);
  const customerId = await getShopperId();
  const [s, page] = await Promise.all([getStrings(), customerId ? getMembershipPage(customerId) : null]);
  const member = page?.member ?? null;
  // Member-only pieces are read only for a member; a guest's page never carries them.
  const [collection, publicCatalogue] = await Promise.all([member ? getMemberCatalogue() : Promise.resolve([]), getCatalogue()]);
  const art = (collection[0] ?? publicCatalogue[0])?.card.image ?? null;
  const loginHref = "/login?next=/membership";

  const thresholds: Record<Tier, number> = { SILVER: 0, GOLD: page?.config.goldSpendPaise ?? 0, PLATINUM: page?.config.platinumSpendPaise ?? 0 };
  const tierName = (t: Tier) => s.text(`membership.tier.${t}`);
  const progress = member?.progress;
  const rows = member ? filterStatement(member.statement, query) : [];
  const filtered = hasStatementFilter(query);
  const hero = "type-label font-semibold uppercase tracking-wider text-gold";

  const body = (
    <>
      <section aria-labelledby="membership-title" data-surface="peacock" className="grid overflow-hidden rounded-panel bg-peacock text-ivory md:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-3 p-6 sm:p-9">
          <p className={hero}>{s.text("membership.eyebrow")}</p>
          <h1 id="membership-title" className="type-page-title text-ivory">
            {member ? s.text("membership.title.member", { tier: tierName(member.tier) }) : s.text("membership.title.guest")}
          </h1>
          {member && progress ? (
            <>
              <p className="type-body">{s.text("membership.spent", { amount: formatInr(member.spendPaise) })}</p>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="type-label">{s.text("membership.progress")}</span>
                {progress.nextAtPaise !== null ? (
                  <span className="type-label tabular-nums">
                    {formatInr(member.spendPaise)} / {formatInr(progress.nextAtPaise)}
                  </span>
                ) : null}
              </div>
              <div
                role="progressbar"
                aria-label={s.text("membership.progress")}
                aria-valuemin={0}
                aria-valuemax={progress.nextAtPaise ?? member.spendPaise}
                aria-valuenow={progress.nextAtPaise === null ? member.spendPaise : Math.min(member.spendPaise, progress.nextAtPaise)}
                className="h-2 w-full overflow-hidden rounded-full bg-tobacco"
              >
                <div className="h-full bg-gold" style={{ width: `${progress.nextAtPaise === null ? 100 : Math.min(100, Math.floor((member.spendPaise * 100) / progress.nextAtPaise))}%` }} />
              </div>
              <p className="type-label">
                {progress.next ? s.text("membership.until", { amount: formatInr(progress.remainingPaise), tier: tierName(progress.next) }) : s.text("membership.highest")}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <ButtonLink href="/offers" variant="secondary" className="border-ivory bg-ivory">
                  {s.text("membership.cta.offers")}
                </ButtonLink>
                <a href="#statement" className="type-body inline-flex min-h-11 items-center text-ivory underline underline-offset-4">
                  {s.text("membership.cta.statement")}
                </a>
              </div>
            </>
          ) : (
            <>
              <p className="type-body measure">{s.text("membership.guest.body")}</p>
              <div className="mt-3">
                {customerId ? (
                  <JoinButton label={s.text("membership.join")} pendingLabel={s.text("membership.joining")} error={s.text("membership.join.error")} loginHref={loginHref} variant="secondary" className="border-ivory bg-ivory" />
                ) : (
                  <ButtonLink href={loginHref} variant="secondary" className="border-ivory bg-ivory">
                    {s.text("membership.signin")}
                  </ButtonLink>
                )}
              </div>
            </>
          )}
        </div>
        {art ? (
          <div className="relative min-h-48 md:min-h-full">
            <Image src={art.url} srcSet={art.srcSet} alt={art.alt} fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" />
          </div>
        ) : null}
      </section>

      {member ? (
        <section aria-label={s.text("membership.metrics")} className="mt-0 grid divide-y divide-gold bg-parchment sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <p className="type-label text-muted">{s.text("membership.points")}</p>
            <p className="type-section tabular-nums text-peacock">{formatCount(member.pointsAvailable)}</p>
            <p className="type-label">{s.text("membership.points.worth", { amount: formatInr(member.pointsAvailable * (page?.config.pointValuePaise ?? 100)) })}</p>
          </div>
          <div className="p-5">
            <p className="type-label text-muted">{s.text("membership.expiry")}</p>
            <p className="type-section text-peacock">{member.expiry ? formatDayShort(member.expiry.at) : "—"}</p>
            <p className="type-label">{member.expiry ? s.text("membership.expiry.points", { points: formatCount(member.expiry.points) }) : s.text("membership.expiry.none")}</p>
          </div>
          <div className="p-5">
            {member.gift && !member.gift.expired && member.gift.balancePaise > 0 ? (
              <>
                <p className="type-label text-muted">{s.text("membership.gift")}</p>
                <p className="type-section tabular-nums text-peacock">{formatInr(member.gift.balancePaise)}</p>
                <p className="type-label">{s.text("membership.gift.until", { date: formatCalendarDate(member.gift.expiresOn) })}</p>
              </>
            ) : (
              <>
                <p className="type-label text-muted">{s.text("membership.collection")}</p>
                <p className="type-section text-peacock">{pluralise({ one: s.text("common.pieces.one"), other: s.text("common.pieces.other") }, collection.length)}</p>
                <a href="#collection" className="type-label text-peacock underline underline-offset-4">
                  {s.text("membership.collection.browse")}
                </a>
              </>
            )}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="tiers" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="tiers" className="type-section text-peacock">
            {s.text("membership.tiers")}
          </h2>
          <p className="type-label text-muted">{s.text("membership.tiers.reset")}</p>
        </div>
        <ul className="mt-4 grid gap-5 md:grid-cols-3">
          {TIERS.map((t) => (
            <li key={t} className={`rounded-panel border-t-2 border-gold p-5 ${member?.tier === t ? "bg-sage" : "bg-parchment"}`}>
              <p className="type-label font-semibold uppercase tracking-wider text-madder">{member?.tier === t ? s.text("membership.tier.yours") : t === "SILVER" ? s.text("membership.tier.start") : s.text("membership.tier.spend")}</p>
              <h3 className="type-section text-peacock">{tierName(t)}</h3>
              <p className="type-body font-semibold">{t === "SILVER" ? s.text("membership.tier.from0") : s.text("membership.tier.from", { amount: formatInr(thresholds[t]) })}</p>
              <p className="type-body mt-2">{s.text(`membership.tier.${t}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <details className="mt-8 border-t border-gold pt-3">
        <summary className="type-body min-h-11 cursor-pointer py-2 font-semibold text-peacock">{s.text("membership.rules.title")}</summary>
        <p className="type-body measure mt-2">{s.text("membership.rules.points", { months: page?.config.expiryMonths ?? 12 })}</p>
        <p className="type-body measure mt-2">{s.text("membership.rules.coupon", { amount: formatInr(page?.config.giftCouponPaise ?? 1_500_000) })}</p>
      </details>

      {member ? (
        <>
          <section id="collection" aria-labelledby="collection-title" className="mt-10 scroll-mt-24">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="collection-title" className="type-section text-peacock">
                {s.text("membership.collection.title")}
              </h2>
              <p className="type-label text-muted">{pluralise({ one: s.text("common.pieces.one"), other: s.text("common.pieces.other") }, collection.length)}</p>
            </div>
            {collection.length === 0 ? (
              <p className="type-body mt-3">{s.text("membership.collection.empty")}</p>
            ) : (
              <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">
                {collection.map((e) => (
                  <li key={e.card.id}>
                    <ProductCard product={e.card} fromLabel={s.text("common.from")} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section id="statement" aria-labelledby="statement-title" className="mt-10 scroll-mt-24">
            <h2 id="statement-title" className="type-section text-peacock">
              {s.text("membership.statement.title")}
            </h2>
            <p className="type-label mt-1 text-muted">{s.text("membership.statement.note")}</p>
            {member.statement.length > 0 ? (
              <form action="/membership#statement" method="get" className="mt-4 flex flex-wrap items-end gap-x-4 gap-y-3">
                <div className="flex flex-col">
                  <label htmlFor="st-from" className="type-label mb-1 font-medium">{s.text("membership.filter.from")}</label>
                  <input id="st-from" type="date" name="from" defaultValue={query.from} className={field} />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="st-to" className="type-label mb-1 font-medium">{s.text("membership.filter.to")}</label>
                  <input id="st-to" type="date" name="to" defaultValue={query.to} className={field} />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="st-kind" className="type-label mb-1 font-medium">{s.text("membership.filter.type")}</label>
                  <select id="st-kind" name="kind" defaultValue={query.kind} className={field}>
                    <option value="">{s.text("membership.filter.type.all")}</option>
                    {STATEMENT_KINDS.map((k) => (
                      <option key={k} value={k}>{s.text(`membership.kind.${k}`)}</option>
                    ))}
                  </select>
                </div>
                <ButtonLink href="/membership#statement" variant="secondary" className={filtered ? "" : "hidden"}>{s.text("membership.filter.clear")}</ButtonLink>
                <button type="submit" className="type-body min-h-11 rounded-control bg-peacock px-5 text-ivory">{s.text("membership.filter.apply")}</button>
              </form>
            ) : null}
            {member.statement.length === 0 ? (
              <p className="type-body mt-3">{s.text("membership.statement.empty")}</p>
            ) : rows.length === 0 ? (
              <p role="status" className="type-body mt-3">{s.text("membership.filter.none")}</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="type-body w-full min-w-[30rem] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-gold">
                      <th scope="col" className="py-2 pr-3 font-semibold">{s.text("membership.statement.date")}</th>
                      <th scope="col" className="px-3 py-2 font-semibold">{s.text("membership.statement.activity")}</th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">{s.text("membership.statement.points")}</th>
                      <th scope="col" className="py-2 pl-3 text-right font-semibold">{s.text("membership.statement.balance")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-b border-sage align-top">
                        <td className="py-3 pr-3">{formatDay(r.at)}</td>
                        <td className="px-3 py-3">
                          {s.text(`membership.kind.${r.kind}`)}
                          {r.orderNumber ? <span className="type-label block text-muted">{orderLabel(r.orderNumber)}</span> : null}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{r.points > 0 ? `+${formatCount(r.points)}` : `−${formatCount(Math.abs(r.points))}`}</td>
                        <td className="py-3 pl-3 text-right tabular-nums">{formatCount(r.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="type-label mt-3 text-muted">
              {s.text("membership.statement.foot", { months: page?.config.expiryMonths ?? 12 })}{" "}
              <Link href="/account" className="text-peacock underline underline-offset-4">
                {s.text("membership.account")}
              </Link>
            </p>
          </section>
        </>
      ) : null}
    </>
  );

  // A signed-in shopper keeps the My Account menu; a guest sees the plain page.
  if (customerId) return <AccountShell current={s.text("membership.crumb")}>{body}</AccountShell>;
  return (
    <Container className="pb-16">
      <Breadcrumb label={s.text("membership.crumb.label")} items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("membership.crumb") }]} />
      {body}
    </Container>
  );
}
