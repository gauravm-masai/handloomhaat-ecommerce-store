import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import { DirectoryControls } from "@/components/weaver/DirectoryControls";
import { DirectoryIntro, DirectorySkeleton, MakerList } from "@/components/weaver/DirectorySections";
import { pluralise } from "@/lib/plural";
import { getStrings, type Strings } from "@/modules/content/strings";
import { getDirectory } from "@/modules/storefront/directory";
import { DIRECTORY_SORTS, directoryHref, hasDirectoryFilters, parseDirectoryQuery, type DirectoryQuery } from "@/modules/storefront/directory-query";

// Read on every request: a story, photograph or product change shows on the next load.
export const dynamic = "force-dynamic";

const PATH = "/weavers";
type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return { title: s.text("directory.title"), description: s.text("directory.body") };
}

export default async function WeaversPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parseDirectoryQuery(await searchParams);
  const s = await getStrings();
  // A new address is a new boundary, so the placeholders show while the next results load.
  return (
    <Suspense key={directoryHref(PATH, query)} fallback={<DirectorySkeleton label={s.text("directory.loading")} />}>
      <Directory query={query} s={s} />
    </Suspense>
  );
}

const plural = (s: Strings, key: string, n: number) => pluralise({ one: s.text(`${key}.one`), other: s.text(`${key}.other`) }, n);

async function Directory({ query, s }: { query: DirectoryQuery; s: Strings }) {
  const directory = await getDirectory(query);
  const { totals } = directory;
  const filtered = hasDirectoryFilters(query);

  const crumbs = [
    { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href },
    { label: s.text("weaver.crumb.weavers") },
  ];
  const counts = [
    { value: totals.makers, label: plural(s, "directory.counts.makers", totals.makers) },
    { value: totals.states, label: plural(s, "directory.counts.states", totals.states) },
    { value: totals.pieces, label: plural(s, "directory.counts.pieces", totals.pieces) },
  ];
  const sorts = DIRECTORY_SORTS.map((value) => ({ value, label: s.text(`directory.sort.${value}`) }));
  const shown = plural(s, "directory.result", directory.makers.length);

  return (
    <>
      <DirectoryIntro
        copy={{ label: s.text("directory.label"), title: s.text("directory.title"), body: s.text("directory.body"), featured: s.text("directory.featured") }}
        counts={counts}
        feature={directory.feature}
      />
      <Container className="pb-16">
        <Breadcrumb label={s.text("listing.crumb.label")} items={crumbs} />
        {directory.quietStates.length > 0 ? (
          <p className="type-label mb-4 text-muted">
            {s.text("directory.states.note", { artisans: totals.states, shop: directory.shopStates, names: directory.quietStates.join(", ") })}
          </p>
        ) : null}
        <DirectoryControls
          copy={{
            search: s.text("directory.search.label"),
            placeholder: s.text("directory.search.placeholder"),
            state: s.text("directory.state.label"),
            allStates: s.text("directory.state.all"),
            weave: s.text("directory.weave.label"),
            allWeaves: s.text("directory.weave.all"),
            sort: s.text("directory.sort.label"),
            clear: s.text("directory.clear"),
            view: s.text("directory.view.label"),
            grid: s.text("directory.view.grid"),
            list: s.text("directory.view.list"),
          }}
          query={{ q: query.q, state: query.state ?? "", weave: query.weave ?? "" }}
          states={directory.states}
          weaves={directory.weaves}
          sorts={sorts}
          sort={query.sort}
          view={query.view}
          filtered={filtered}
        />
        <p aria-live="polite" className="type-body mb-5 font-semibold text-ink">
          {filtered ? s.text("directory.result.filtered", { n: directory.makers.length, total: totals.makers }) : shown}
        </p>
        {directory.makers.length > 0 ? (
          <MakerList
            makers={directory.makers}
            list={query.view === "list"}
            label={s.text("directory.results")}
            pieces={(n) => plural(s, "directory.pieces", n)}
            noPicture={s.text("directory.placeholder.label")}
          />
        ) : (
          <div className="flex flex-col items-start gap-4 rounded-panel bg-sage p-6 sm:p-8" role="status">
            <h2 className="type-section text-peacock">{s.text("directory.empty.heading")}</h2>
            <p className="type-body measure">{s.text("directory.empty.body")}</p>
            <Link href={PATH} className="type-body font-semibold text-peacock underline underline-offset-4">
              {s.text("directory.empty.reset")}
            </Link>
          </div>
        )}
      </Container>
    </>
  );
}
