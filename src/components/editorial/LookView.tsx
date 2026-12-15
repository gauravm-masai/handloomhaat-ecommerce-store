import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { LookBuilder } from "@/components/editorial/LookBuilder";
import { Eyebrow } from "@/components/editorial/Hero";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import { cn } from "@/lib/cn";
import { getStrings } from "@/modules/content/strings";
import type { LookPage } from "@/modules/editorial/queries";
import { lookHref } from "@/modules/editorial/queries";
import { parsePicks, type PieceChoice } from "@/modules/editorial/rules";

type SearchParams = Record<string, string | string[] | undefined>;

/** One look: its pieces photographed separately on the left, the styling note, choices and subtotal on the right. */
export async function LookView({ look, searchParams }: { look: LookPage; searchParams: SearchParams }) {
  const s = await getStrings();
  const choices: PieceChoice[] = look.pieces.map((p) => ({ code: p.code, optional: p.optional, variants: p.variants }));
  const initial = Object.fromEntries(parsePicks(searchParams, choices));
  const index = String(look.index + 1).padStart(2, "0");
  const next = look.total > 1;

  return (
    <Container className="pb-16">
      <Breadcrumb label={s.text("listing.crumb.label")} items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("lookbook.crumb") }]} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="type-page-title text-peacock">{s.text("lookbook.title")}</h1>
        <p className="type-label text-muted">{s.text("lookbook.counter", { n: index, total: String(look.total).padStart(2, "0") })}</p>
      </div>
      <nav aria-label={s.text("lookbook.tabs")} className="my-6 flex flex-wrap gap-x-6 border-y border-field-border">
        {look.tabs.map((tab) => (
          <Link
            key={tab.slug}
            href={tab.href}
            aria-current={tab.slug === look.slug ? "page" : undefined}
            className={cn("type-body inline-flex min-h-11 items-center border-b-4 border-transparent text-ink no-underline hover:text-peacock", tab.slug === look.slug && "border-peacock font-semibold text-peacock")}
          >
            {tab.occasion}
          </Link>
        ))}
      </nav>

      <div className="grid gap-8 lg:grid-cols-[52%_44%] lg:justify-between">
        <div>
          {look.pieces.length > 0 ? (
            <>
              <ul className="grid list-none grid-cols-2 gap-3 p-0">
                {look.pieces.map((p, i) => (
                  <li key={p.code} className={cn(i % 2 === 1 && "sm:mt-14")}>
                    <Link href={p.href} className="relative block aspect-[2/3] overflow-hidden rounded-panel bg-sage">
                      {p.cover ? <Image src={p.cover.url} srcSet={p.cover.srcSet} alt={p.cover.alt} fill priority={i === 0} sizes="(min-width: 1024px) 26vw, 46vw" className="object-cover" /> : null}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="type-label mt-3 text-muted">{s.text("lookbook.note")}</p>
            </>
          ) : null}
        </div>
        <div>
          <Eyebrow>{look.occasion}</Eyebrow>
          <h2 className="type-section mt-1 text-peacock">{look.title}</h2>
          <p className="type-body mt-3">{look.styling}</p>
          {look.pieces.length > 0 ? (
            <div className="mt-4">
              <LookBuilder
                key={look.slug}
                slug={look.slug}
                path={lookHref(look.slug)}
                bagHref={s.link("lookbook.success.bag").href}
                pieces={look.pieces.map((p) => ({ code: p.code, name: p.name, href: p.href, optional: p.optional, fabric: p.fabric, colour: p.colour, detail: p.detail, variants: p.variants }))}
                initial={initial}
                copy={s.group("lookbook")}
              />
            </div>
          ) : (
            <p className="type-body mt-4 rounded-panel bg-sage p-4" role="status">
              {s.text("lookbook.shopping.none")}
            </p>
          )}
          {look.story ? (
            <p className="type-body mt-4 font-semibold">
              <Link href={look.story.href} className="text-peacock underline underline-offset-4">
                {s.text("lookbook.story")}
              </Link>
            </p>
          ) : null}
        </div>
      </div>

      {next ? (
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
          <Link href={look.previous.href} className="type-body font-semibold text-peacock underline underline-offset-4">
            {s.text("lookbook.previous")}: {look.previous.occasion}
          </Link>
          <Link href={look.next.href} className="type-body font-semibold text-peacock underline underline-offset-4">
            {s.text("lookbook.next")}: {look.next.occasion}
          </Link>
        </div>
      ) : null}
    </Container>
  );
}
