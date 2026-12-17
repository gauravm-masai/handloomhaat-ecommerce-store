import type { Metadata } from "next";
import { Suspense } from "react";
import { RecentStrip } from "@/components/recent/RecentStrip";
import { ActiveFilters } from "@/components/shop/ActiveFilters";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { EmptyResults } from "@/components/shop/EmptyResults";
import { FilterRail, type RailGroup } from "@/components/shop/FilterRail";
import { ImageSearchProvider, VisualResults } from "@/components/shop/ImageSearch";
import { ListingBanner } from "@/components/shop/ListingBanner";
import { ListingShell, Results } from "@/components/shop/ListingShell";
import { ListingSkeleton } from "@/components/shop/ListingSkeleton";
import { ListingToolbar } from "@/components/shop/ListingToolbar";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { RangeFilters } from "@/components/shop/RangeFilters";
import { SearchBox } from "@/components/shop/SearchBox";
import { Container } from "@/components/ui/Container";
import { ProductCard } from "@/components/ui/ProductCard";
import { formatInr } from "@/lib/money";
import { pluralise } from "@/lib/plural";
import { getShopperId } from "@/lib/session";
import { hasAiConsent } from "@/modules/ai/consent";
import { remainingToday } from "@/modules/ai/quota";
import { getStrings, type Strings } from "@/modules/content/strings";
import { getListing } from "@/modules/storefront/listing";
import {
  FACET_KEYS,
  SORT_KEYS,
  hasFilters,
  listingHref,
  parseBand,
  parseListingQuery,
  rangeInvalid,
  type Constraint,
  type FacetKey,
  type ListingQuery,
} from "@/modules/storefront/listing-query";
import { parseSearch } from "@/modules/storefront/search-query";
import { viewerKey } from "@/modules/tryon/service";

// Read on every request: a price or wording change shows on the next load.
export const dynamic = "force-dynamic";

const PATH = "/products";
// The facets that start open; the rest open when one of their values is chosen.
const OPEN_FACETS: FacetKey[] = ["price", "weave"];

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  const [s, raw] = await Promise.all([getStrings(), searchParams]);
  const query = parseListingQuery(raw);
  const title = query.q ? s.text("listing.title.search", { q: query.q }) : s.text("listing.title.default");
  return { title };
}

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const query = parseListingQuery(raw);
  const [s, customerId] = await Promise.all([getStrings(), getShopperId()]);
  const [allowance, aiConsent] = customerId ? await Promise.all([remainingToday(customerId), hasAiConsent(customerId)]) : [null, false];
  const searchCopy = s.group("search");
  // A new address is a new boundary, so the placeholders show while the next results load.
  return (
    // The shell stays mounted across changes, so an open filter panel on a phone stays open.
    <ListingShell>
      {/* Above the results' boundary, so what is typed and the reference picture survive a change of filters. */}
      <ImageSearchProvider copy={searchCopy} viewer={customerId ? viewerKey(customerId) : null} allowance={allowance} aiConsent={aiConsent}>
        <Container className="py-3">
          <SearchBox copy={searchCopy} />
        </Container>
        <Suspense key={listingHref(PATH, query, true)} fallback={<ListingSkeleton label={s.text("listing.loading")} />}>
          <Listing query={query} s={s} />
        </Suspense>
      </ImageSearchProvider>
      <RecentStrip copy={s.group("recent")} />
    </ListingShell>
  );
}

/** "Under ₹2,000", "₹2,000 – ₹4,999" or "₹10,000 and above", worded from the strings. */
function priceLabel(s: Strings, band: { from: number; to: number | null }): string {
  if (band.to === null) return s.text("listing.price.over", { min: formatInr(band.from * 100) });
  if (band.from === 0) return s.text("listing.price.under", { max: formatInr(band.to * 100) });
  return s.text("listing.price.between", { min: formatInr(band.from * 100), max: formatInr((band.to - 1) * 100) });
}

const emptyQuery = parseListingQuery({});

async function Listing({ query, s }: { query: ListingQuery; s: Strings }) {
  const listing = await getListing(query);
  const { context } = listing;
  const without = (edit: (q: ListingQuery) => ListingQuery) => listingHref(PATH, edit({ ...query, facets: { ...query.facets }, cursor: null }));
  const countText = pluralise({ one: s.text("listing.count.one"), other: s.text("listing.count.other") }, listing.total);

  // ── Heading: a search comes before a collection, then a category, then one weave. ──
  const subject = context.subject;
  const title =
    subject?.kind === "search" ? s.text("listing.title.search", { q: subject.name }) : (subject?.name ?? s.text(query.sort === "newest" ? "listing.title.newest" : "listing.title.default"));
  const subtitle =
    listing.total === 0
      ? s.text("listing.subtitle.none")
      : (subject?.description ??
        s.text("listing.subtitle.some", {
          weaves: pluralise({ one: s.text("listing.subtitle.weaves.one"), other: s.text("listing.subtitle.weaves.other") }, listing.weaves),
          states: pluralise({ one: s.text("listing.subtitle.states.one"), other: s.text("listing.subtitle.states.other") }, listing.states),
        }));

  const trail: { label: string; href?: string }[] =
    subject?.kind === "category"
      ? context.categoryTrail.map((c, i, all) => ({
          label: c.name,
          href: i < all.length - 1 ? listingHref(PATH, { ...emptyQuery, category: c.slug }) : undefined,
        }))
      : subject
        ? [{ label: title }]
        : [];
  const crumbs = [
    { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href },
    { label: s.text("listing.crumb.shop"), href: trail.length > 0 ? s.link("listing.crumb.shop").href : undefined },
    ...trail,
  ];

  // ── Facets and chips ──
  const labelOf = (key: FacetKey, option: { value: string; label: string }) => {
    if (key !== "price") return option.label;
    const band = parseBand(option.value);
    return band ? priceLabel(s, band) : option.label;
  };
  const groups: RailGroup[] = listing.facets.map((g) => ({
    key: g.key,
    label: s.text(`listing.facet.${g.key}`),
    open: OPEN_FACETS.includes(g.key),
    options: g.options.map((o) => ({ ...o, label: labelOf(g.key, o) })),
  }));

  // A minimum above the maximum matches nothing and is set aside, so it gets no chip.
  const badRange = rangeInvalid(query);
  const chips = [
    ...(query.q ? [{ id: "q", label: query.q, href: without((q) => ({ ...q, q: "" })) }] : []),
    ...(subject?.kind === "collection" ? [{ id: "collection", label: subject.name, href: without((q) => ({ ...q, collection: null })) }] : []),
    ...(query.category && context.categoryTrail.length > 0
      ? [{ id: "category", label: context.categoryTrail[context.categoryTrail.length - 1].name, href: without((q) => ({ ...q, category: null })) }]
      : []),
    ...(!badRange && query.min !== null ? [{ id: "min", label: s.text("search.chip.min", { price: formatInr(query.min * 100) }), href: without((q) => ({ ...q, min: null })) }] : []),
    ...(!badRange && query.max !== null ? [{ id: "max", label: s.text("search.chip.max", { price: formatInr(query.max * 100) }), href: without((q) => ({ ...q, max: null })) }] : []),
    ...FACET_KEYS.flatMap((key) =>
      query.facets[key].map((value) => {
        const option = groups.find((g) => g.key === key)?.options.find((o) => o.value === value);
        return { id: `${key}:${value}`, label: option?.label ?? value, href: without((q) => ({ ...q, facets: { ...q.facets, [key]: q.facets[key].filter((v) => v !== value) } })) };
      }),
    ),
  ].map((c) => ({ ...c, remove: s.text("listing.filters.remove", { name: c.label }) }));

  // With words to match, the default order is by how well each piece matches them.
  const sorts = SORT_KEYS.map((value) => ({ value, label: s.text(value === "featured" && query.q ? "listing.sort.relevance" : `listing.sort.${value}`) }));
  const unknown = parseSearch(query.q).unknown;
  const missedLabel = (c: Constraint) => {
    if (c.kind === "word") return `“${c.value}”`;
    if (c.kind === "facet") return s.text(`listing.facet.${c.key}`);
    return s.text(`search.differs.${c.kind}`);
  };
  const rating = s.text("search.rating");
  const moreHref = listing.nextCursor ? listingHref(PATH, { ...query, cursor: listing.nextCursor }, true) : null;
  const quick = {
    open: s.text("listing.quick.open"),
    label: s.text("listing.quick.label"),
    close: s.text("listing.quick.close"),
    sizes: s.text("listing.quick.sizes"),
    colour: s.text("listing.quick.colour"),
    maker: s.text("listing.quick.maker"),
    other: s.text("listing.quick.other"),
    full: s.text("listing.quick.full"),
    from: s.text("common.from"),
  };
  // Clearing filters keeps what was typed (and any reference picture) and the chosen order; starting over drops all three.
  const cleared = listingHref(PATH, { ...emptyQuery, q: query.q, sort: query.sort });

  return (
    <>
      <ListingBanner label={s.text("listing.label")} title={title} subtitle={subtitle} image={listing.total > 0 ? listing.banner : null} />
      <Container className="pb-16">
        <Breadcrumb label={s.text("listing.crumb.label")} items={crumbs} />
        <ListingToolbar
          copy={{
            filters: s.text("listing.filters.open"),
            sort: s.text("listing.sort.label"),
            collection: s.text("listing.collection.label"),
            allCollections: s.text("listing.collection.all"),
          }}
          count={countText}
          collection={query.collection}
          collections={listing.collections.map((c) => ({ value: c.slug, label: c.name }))}
          sort={query.sort}
          sorts={sorts}
        />
        <ActiveFilters label={s.text("listing.filters.applied")} chips={chips} />
        {unknown.length > 0 ? <p className="type-label mb-4 text-muted">{s.text("search.unknown", { words: unknown.join(", ") })}</p> : null}
        <div className="lg:flex lg:gap-8">
          <FilterRail
            groups={groups}
            copy={{ heading: s.text("listing.filters.heading"), clear: s.text("listing.filters.clear") }}
            clearHref={cleared}
            anySelected={hasFilters({ ...query, q: "" })}
            range={
              <RangeFilters
                key={`${query.min}-${query.max}`}
                copy={s.group("search")}
                categories={listing.categories.map((c) => ({ value: c.slug, label: c.name }))}
                category={query.category}
                min={query.min}
                max={query.max}
                invalid={badRange}
              />
            }
          />
          <Results className="min-w-0 flex-1">
            <VisualResults copy={{ from: s.text("common.from"), quick, rating }}>
            {listing.cards.length > 0 ? (
              <ProductGrid
                cards={listing.cards}
                moreHref={moreHref}
                copy={{
                  results: s.text("listing.results"),
                  from: s.text("common.from"),
                  quick,
                  more: s.text("listing.more"),
                  status: s.text("listing.more.status", { shown: listing.cards.length, total: listing.total }),
                  rating,
                }}
              />
            ) : (
              <>
                <EmptyResults
                  heading={s.text("listing.empty.heading")}
                  body={s.text("listing.empty.body")}
                  reset={{ label: s.text("listing.empty.reset"), href: PATH }}
                />
                {listing.alternatives.length > 0 ? (
                  <section aria-labelledby="alternatives-heading" className="mt-10">
                    <h2 id="alternatives-heading" className="type-section text-peacock">
                      {s.text("search.alternatives.heading")}
                    </h2>
                    <p className="type-body mb-5">{s.text("search.alternatives.body")}</p>
                    <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-3 lg:gap-x-6">
                      {listing.alternatives.map(({ card, missed }) => (
                        <li key={card.id}>
                          <ProductCard product={card} fromLabel={s.text("common.from")} ratingLabel={rating} />
                          <p className="type-label mt-1 text-madder">{s.text("search.differs", { list: missed.map(missedLabel).join(", ") })}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </>
            )}
            </VisualResults>
          </Results>
        </div>
      </Container>
    </>
  );
}
