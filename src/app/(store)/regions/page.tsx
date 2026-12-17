import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Eyebrow } from "@/components/editorial/Hero";
import { Container } from "@/components/ui/Container";
import { pluralise } from "@/lib/plural";
import { getStrings } from "@/modules/content/strings";
import { getRegions } from "@/modules/editorial/queries";
import { getDirectoryEntries } from "@/modules/storefront/directory";

// Read on every request: a product or state change shows on the next load.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return { title: s.text("regions.meta.title"), description: s.text("regions.meta.description") };
}

export default async function RegionsPage() {
  const [s, regions, makers] = await Promise.all([getStrings(), getRegions(), getDirectoryEntries()]);
  // Makers' states with no piece on sale are not regions to shop, but they are why Our Weavers counts more states.
  const shown = new Set(regions.map((r) => r.name));
  const quiet = [...new Set(makers.map((m) => m.state))].filter((st) => !shown.has(st)).sort();
  return (
    <Container className="pb-16">
      <Breadcrumb label={s.text("listing.crumb.label")} items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("regions.crumb") }]} />
      <Eyebrow>{s.text("regions.label")}</Eyebrow>
      <h1 className="type-page-title mt-2 text-peacock">{s.text("regions.title")}</h1>
      <p className="type-body measure mt-3">{s.text("regions.lead")}</p>
      {quiet.length > 0 ? <p className="type-label measure mt-2 text-muted">{s.text("regions.note", { shop: regions.length, names: quiet.join(", ") })}</p> : null}
      {regions.length > 0 ? (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {regions.map((r) => (
            <li key={r.name} className="flex flex-col gap-2 rounded-panel bg-parchment p-6" data-surface="parchment">
              <h2 className="type-section text-peacock">{r.name}</h2>
              <p className="type-label text-muted">{pluralise({ one: s.text("common.pieces.one"), other: s.text("common.pieces.other") }, r.pieces)}</p>
              {r.description ? <p className="type-body">{r.description}</p> : null}
              <p className="type-body">
                <b>{s.text("regions.weaves")}: </b>
                {r.weaves.join(", ")}
              </p>
              <p className="type-body">
                <b>{s.text("regions.makers")}: </b>
                {r.makers.join(", ")}
              </p>
              <Link href={r.href} className="type-body mt-1 font-semibold text-peacock underline underline-offset-4">
                {s.text("regions.card.view", { state: r.name })}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-body mt-8" role="status">
          {s.text("regions.empty")}
        </p>
      )}
    </Container>
  );
}
