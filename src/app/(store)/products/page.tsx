import type { Metadata } from "next";
import { Suspense } from "react";
import { RecentStrip } from "@/components/recent/RecentStrip";
import { ActiveFilters } from "@/components/shop/ActiveFilters";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { EmptyResults } from "@/components/shop/EmptyResults";
import { FilterRail, type RailGroup } from "@/components/shop/FilterRail";
import { ListingBanner } from "@/components/shop/ListingBanner";
import { ListingShell, Results } from "@/components/shop/ListingShell";
import { ListingSkeleton } from "@/components/shop/ListingSkeleton";
import { ListingToolbar } from "@/components/shop/ListingToolbar";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { Container } from "@/components/ui/Container";
import { formatInr } from "@/lib/money";
import { pluralise } from "@/lib/plural";
import { getStrings, type Strings } from "@/modules/content/strings";
import { getListing } from "@/modules/storefront/listing";
import {
  FACET_KEYS,
  SORT_KEYS,
  hasFilters,
  listingHref,
  parseBand,
  parseListingQuery,
  type FacetKey,
  type ListingQuery,
} from "@/modules/storefront/listing-query";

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
  const s = await getStrings();
  // A new address is a new boundary, so the placeholders show while the next results load.
  return (
    // The shell stays mounted across changes, so an open filter panel on a phone stays open.
    <ListingShell>
      <Suspense key={listingHref(PATH, query, true)} fallback={<ListingSkeleton label={s.text("listing.loading")} />}>
        <Listing query={query} s={s} />
      </Suspense>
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
    subject?.kind === "search" ? s.text("listing.title.search", { q: subject.name }) : (subject?.name ?? s.text("listing.title.default"));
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

  const chips = [
    ...(query.q ? [{ id: "q", label: query.q, href: without((q) => ({ ...q, q: "" })) }] : []),
    ...(subject?.kind === "collection" ? [{ id: "collection", label: subject.name, href: without((q) => ({ ...q, collection: null })) }] : []),
    ...(query.category && context.categoryTrail.length > 0
      ? [{ id: "category", label: context.categoryTrail[context.categoryTrail.length - 1].name, href: without((q) => ({ ...q, category: null })) }]
      : []),
    ...FACET_KEYS.flatMap((key) =>
      query.facets[key].map((value) => {
        const option = groups.find((g) => g.key === key)?.options.find((o) => o.value === value);
        return { id: `${key}:${value}`, label: option?.label ?? value, href: without((q) => ({ ...q, facets: { ...q.facets, [key]: q.facets[key].filter((v) => v !== value) } })) };
      }),
    ),
  ].map((c) => ({ ...c, remove: s.text("listing.filters.remove", { name: c.label }) }));

  const sorts = SORT_KEYS.map((value) => ({ value, label: s.text(`listing.sort.${value}`) }));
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

  return (
    <>
      <ListingBanner label={s.text("listing.label")} title={title} subtitle={subtitle} image={listing.total > 0 ? listing.banner : null} />
      <Container className="pb-16">
        <Breadcrumb label={s.text("listing.crumb.label")} items={crumbs} />
        <ListingToolbar
          copy={{
            filters: s.text("listing.filters.open"),
            search: s.text("listing.search.label"),
            searchPlaceholder: s.text("listing.search.placeholder"),
            sort: s.text("listing.sort.label"),
            collection: s.text("listing.collection.label"),
            allCollections: s.text("listing.collection.all"),
          }}
          count={countText}
          query={query.q}
          collection={query.collection}
          collections={listing.collections.map((c) => ({ value: c.slug, label: c.name }))}
          sort={query.sort}
          sorts={sorts}
        />
        <ActiveFilters label={s.text("listing.filters.applied")} chips={chips} />
        <div className="lg:flex lg:gap-8">
          <FilterRail
            groups={groups}
            copy={{ heading: s.text("listing.filters.heading"), clear: s.text("listing.filters.clear") }}
            clearHref={PATH}
            anySelected={hasFilters(query)}
          />
          <Results className="min-w-0 flex-1">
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
                }}
              />
            ) : (
              <EmptyResults
                heading={s.text("listing.empty.heading")}
                body={s.text("listing.empty.body")}
                reset={{ label: s.text("listing.empty.reset"), href: PATH }}
              />
            )}
          </Results>
        </div>
      </Container>
    </>
  );
}
