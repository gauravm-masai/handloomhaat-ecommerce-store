import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewFilters } from "@/components/reviews/ReviewFilters";
import { CustomersSay, ReviewItem } from "@/components/reviews/ReviewList";
import { Stars } from "@/components/reviews/Stars";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { ButtonLink } from "@/components/ui/Button";
import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { isMember } from "@/modules/loyalty/membership";
import { parseReviewQuery } from "@/modules/reviews/rules";
import { getReviewGate, getReviewsPage } from "@/modules/reviews/service";

// Reviews change as customers write them, and who may see a member-only piece depends on who asks.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Product reviews" };

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ProductReviewsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const filter = parseReviewQuery(query);
  const customerId = await getShopperId();
  const member = customerId ? await isMember(customerId) : false;
  const [s, page] = await Promise.all([getStrings(), getReviewsPage(slug, filter, member)]);
  if (!page) notFound();
  const gate = await getReviewGate(customerId, page.product.id);
  const { aggregate: agg } = page;
  const filtered = filter.rating !== null || filter.photosOnly;
  const productHref = `/products/${slug}`;
  const thanks = query.thanks === "1";
  const loginHref = `/login?next=${encodeURIComponent(`${productHref}/reviews`)}`;

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("reviews.crumb.label")}
        items={[
          { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href },
          { label: page.product.name, href: productHref },
          { label: s.text("reviews.crumb") },
        ]}
      />
      {thanks ? (
        <p role="status" className="type-body mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock">
          {s.text("reviews.thanks")}
        </p>
      ) : null}
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.55fr)_minmax(18rem,1fr)] lg:items-start">
        <div className="flex flex-col gap-6">
          <header className="grid grid-cols-[6rem_1fr] items-center gap-4 sm:grid-cols-[9rem_1fr] sm:gap-6">
            <div className="relative aspect-[4/5] overflow-hidden rounded-control bg-sage">
              {page.product.imageUrl ? <Image src={page.product.imageUrl} srcSet={page.product.imageSrcSet} alt="" fill sizes="9rem" className="object-cover" /> : null}
            </div>
            <div>
              <p className="type-label font-semibold uppercase tracking-wider text-madder">{s.text("reviews.eyebrow")}</p>
              <h1 className="type-page-title text-peacock">{page.product.name}</h1>
              <p className="type-label text-muted">{[page.product.weave, page.product.state].filter(Boolean).join(" · ")}</p>
              <Link href={productHref} className="type-body mt-1 inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                {s.text("reviews.back")}
              </Link>
            </div>
          </header>

          {page.summary ? <CustomersSay summary={page.summary} s={s} /> : null}

          <section aria-labelledby="reviews-list">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="reviews-list" className="type-section text-peacock">
                {s.text("reviews.list", { n: page.total })}
              </h2>
              <ReviewFilters filter={filter} copy={s.group("reviews.filter")} />
            </div>
            {page.reviews.length === 0 ? (
              <p className="type-body mt-4">
                {agg.count === 0 ? s.text("reviews.none") : s.text("reviews.noMatch")}{" "}
                {filtered ? (
                  <Link href={`/products/${slug}/reviews`} className="text-peacock underline underline-offset-4">
                    {s.text("reviews.clear")}
                  </Link>
                ) : null}
              </p>
            ) : (
              <>
                <ul className="mt-3">
                  {page.reviews.map((r) => (
                    <ReviewItem key={r.id} review={r} s={s} />
                  ))}
                </ul>
                {page.hasMore ? (
                  <div className="mt-4">
                    <ButtonLink
                      href={`?${new URLSearchParams({ ...(filter.rating ? { rating: String(filter.rating) } : {}), ...(filter.sort !== "recent" ? { sort: filter.sort } : {}), ...(filter.photosOnly ? { photos: "1" } : {}), page: String(filter.page + 1) })}`}
                      variant="secondary"
                      scroll={false}
                    >
                      {s.text("reviews.more")}
                    </ButtonLink>
                  </div>
                ) : null}
              </>
            )}
          </section>
        </div>

        <aside aria-labelledby="ratings-title" className="rounded-panel border-t-2 border-gold bg-parchment p-6">
          <h2 id="ratings-title" className="type-section text-peacock">
            {s.text("reviews.ratings")}
          </h2>
          <div className="mt-2 flex items-center gap-3">
            <span className="type-page-title tabular-nums text-peacock">{agg.count ? agg.average.toFixed(1) : "—"}</span>
            {agg.count ? <Stars value={agg.average} label={s.text("reviews.average", { average: agg.average.toFixed(1) })} /> : null}
          </div>
          <p className="type-body">{s.text(agg.count === 1 ? "reviews.basedOn.one" : "reviews.basedOn.other", { n: agg.count })}</p>
          <ul className="mt-3 flex flex-col gap-1">
            {([5, 4, 3, 2, 1] as const).map((n) => (
              <li key={n}>
                <Link
                  href={`?rating=${n}`}
                  scroll={false}
                  aria-label={s.text("reviews.bar", { n, count: agg.histogram[n] })}
                  className="grid min-h-11 grid-cols-[2.5rem_1fr_2rem] items-center gap-3 text-ink no-underline"
                >
                  <span className="type-body tabular-nums">{n} ★</span>
                  <span className="h-2 overflow-hidden rounded-full bg-ivory">
                    <span className="block h-full bg-peacock" style={{ width: `${agg.count ? Math.round((agg.histogram[n] * 100) / agg.count) : 0}%` }} />
                  </span>
                  <span className="type-label tabular-nums">{agg.histogram[n]}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            {gate.state === "GUEST" ? (
              <ButtonLink href={loginHref}>{s.text("reviews.gate.signin")}</ButtonLink>
            ) : gate.state === "WRITE" ? (
              <ButtonLink href={`/reviews/write?item=${gate.orderItemId}`}>{s.text("reviews.gate.write")}</ButtonLink>
            ) : gate.state === "DONE" ? (
              <p className="type-body rounded-control bg-sage p-3 text-peacock">{s.text("reviews.gate.done")}</p>
            ) : (
              <p className="type-body rounded-control bg-sage p-3 text-peacock">{s.text("reviews.gate.notYet")}</p>
            )}
          </div>
        </aside>
      </div>
    </Container>
  );
}
