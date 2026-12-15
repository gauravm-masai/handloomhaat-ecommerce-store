import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { CraftCard } from "@/components/editorial/CraftCard";
import { HeritageControls } from "@/components/editorial/HeritageControls";
import { Eyebrow } from "@/components/editorial/Hero";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";
import { getHeritage } from "@/modules/editorial/queries";
import { hasHeritageFilters, parseHeritageQuery } from "@/modules/editorial/rules";

// Read on every request: a product, state or maker change shows on the next load.
export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return { title: s.text("heritage.meta.title"), description: s.text("heritage.meta.description") };
}

export default async function HeritagePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parseHeritageQuery(await searchParams);
  const [s, heritage] = await Promise.all([getStrings(), getHeritage(query)]);
  const filtered = hasHeritageFilters(query);
  const stories = s.link("heritage.stories");
  const regions = s.link("heritage.regions");

  return (
    <Container className="pb-16">
      <Breadcrumb label={s.text("listing.crumb.label")} items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("heritage.crumb") }]} />
      <Eyebrow>{s.text("heritage.label")}</Eyebrow>
      <h1 className="type-page-title mt-2 text-peacock">{s.text("heritage.title")}</h1>
      <p className="type-body measure mt-3">{s.text("heritage.lead")}</p>
      <p className="type-body mt-3 flex flex-wrap gap-x-6 gap-y-2 font-semibold">
        <Link href={stories.href} className="text-peacock underline underline-offset-4">
          {stories.label}
        </Link>
        <Link href={regions.href} className="text-peacock underline underline-offset-4">
          {regions.label}
        </Link>
      </p>

      <HeritageControls
        copy={{
          search: s.text("heritage.search.label"),
          placeholder: s.text("heritage.search.placeholder"),
          submit: s.text("heritage.search.submit"),
          state: s.text("heritage.state.label"),
          allStates: s.text("heritage.state.all"),
          clear: s.text("heritage.clear"),
        }}
        action="/weaves"
        query={{ q: query.q, state: query.state ?? "" }}
        states={heritage.states}
        filtered={filtered}
      />
      <p aria-live="polite" className="type-body mb-5 font-semibold text-ink">
        {s.text("heritage.count", { n: heritage.crafts.length, total: heritage.total })}
      </p>

      {heritage.crafts.length > 0 ? (
        <ul aria-label={s.text("heritage.results")} className="grid gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {heritage.crafts.map((craft) => (
            <li key={craft.slug}>
              <CraftCard craft={craft} explore={s.text("heritage.card.explore")} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-panel bg-sage p-6 sm:p-8" role="status">
          <h2 className="type-section text-peacock">{s.text("heritage.empty.heading")}</h2>
          <p className="type-body measure">{s.text("heritage.empty.body")}</p>
          <Link href={s.link("heritage.empty.reset").href} className="type-body font-semibold text-peacock underline underline-offset-4">
            {s.text("heritage.empty.reset")}
          </Link>
        </div>
      )}
    </Container>
  );
}
