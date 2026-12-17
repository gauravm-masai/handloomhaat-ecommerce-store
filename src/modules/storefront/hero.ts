import "server-only";
import { getDb } from "@/lib/db";
import { publicProducts } from "@/modules/catalog/visibility";
import { productHref, resolveLink } from "@/modules/content/links";
import { mediaUrl } from "@/modules/content/media";
import { hiddenContent } from "@/modules/marketing/visibility";
import { getStrings } from "@/modules/content/strings";
import { selectHero, type Story } from "./hero-select";

export type HeroLink = { label: string; href: string };
export type HeroSlideView = {
  id: string;
  story: Story;
  label: string;
  headline: string;
  body: string;
  image: { url: string; alt: string; focalX: number; focalY: number; credit: string | null };
  primary: HeroLink;
  secondary: HeroLink | null;
  /** "Shop this look": the slide's own product, when it has one. */
  look: HeroLink | null;
};

/**
 * The hero for this visit. A slide whose product or maker is no longer on sale
 * is left out, so the hero never points at something withdrawn.
 */
export async function getHeroSlides(now: Date, firstVisit: boolean): Promise<HeroSlideView[]> {
  const [rows, strings, hidden] = await Promise.all([
    getDb().heroSlide.findMany({
      include: {
        media: true,
        product: { select: { slug: true, status: true, memberOnly: true, weave: true, state: true } },
        weaver: { select: { slug: true, state: true, specialities: true } },
      },
    }),
    getStrings(),
    hiddenContent(),
  ]);

  const sellable = rows.filter(
    (r) => !hidden.has(`banner:${r.id}`) && (!r.product || (r.product.status === publicProducts.status && r.product.memberOnly === false)),
  );

  const resolved = new Map<string, HeroSlideView>();
  for (const r of sellable) {
    const context = { productSlug: r.product?.slug, weaverSlug: r.weaver?.slug };
    const primaryHref = resolveLink({ kind: r.primaryKind, ref: r.primaryRef }, context);
    if (!primaryHref) continue;
    const secondaryHref = r.secondaryKind
      ? resolveLink({ kind: r.secondaryKind, ref: r.secondaryRef }, context)
      : null;
    resolved.set(r.id, {
      id: r.id,
      story: r.story,
      label: r.label ?? strings.text(`home.hero.label.${r.story.toLowerCase()}`),
      headline: r.headline,
      body: r.body,
      image: {
        url: mediaUrl(r.media.objectKey),
        alt: r.media.altText,
        focalX: r.media.focalX,
        focalY: r.media.focalY,
        credit: r.media.credit,
      },
      primary: { label: r.primaryLabel, href: primaryHref },
      secondary: secondaryHref && r.secondaryLabel ? { label: r.secondaryLabel, href: secondaryHref } : null,
      // Left out when the slide's own buttons already lead to that product page.
      look: r.product && ![primaryHref, secondaryHref].includes(productHref(r.product.slug)) ? { label: strings.text("home.hero.look"), href: productHref(r.product.slug) } : null,
    });
  }

  const ids = selectHero(
    sellable
      .filter((r) => resolved.has(r.id))
      .map((r) => ({
        id: r.id,
        story: r.story,
        pinned: r.pinned,
        fallback: r.fallback,
        paused: r.paused,
        startsAt: r.startsAt,
        endsAt: r.endsAt,
        weave: r.product?.weave ?? r.weaver?.specialities[0] ?? null,
        state: r.product?.state ?? r.weaver?.state ?? null,
      })),
    now,
    firstVisit,
  );
  return ids.flatMap((id) => resolved.get(id) ?? []);
}
