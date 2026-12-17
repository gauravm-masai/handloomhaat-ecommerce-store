import "server-only";
import { getDb } from "@/lib/db";
import { publicProducts } from "@/modules/catalog/visibility";
import { productHref, resolveLink } from "@/modules/content/links";
import { mediaUrl } from "@/modules/content/media";
import { campaignOfContent, hiddenContent } from "@/modules/marketing/visibility";
import { getStrings } from "@/modules/content/strings";
import { pickLines, selectHero, type Story } from "./hero-select";

export const isSareeSlide = (p: { productType: string | null }) => p.productType?.trim().toLowerCase() === "saree";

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
  /** The running campaign this slide belongs to, so its views and clicks can be counted. */
  campaignId: string | null;
};

/**
 * The hero for this visit. The words on each slide are brand lines about
 * HandloomHaat, not the product: a few are drawn from the stored list and drawn
 * again every hour, so the page looks new even when a picture stays. A slide whose product or maker is no longer on sale
 * is left out, so the hero never points at something withdrawn.
 */
export async function getHeroSlides(now: Date, firstVisit: boolean): Promise<HeroSlideView[]> {
  const [rows, strings, hidden, campaigns, taglines] = await Promise.all([
    getDb().heroSlide.findMany({
      include: {
        media: true,
        product: { select: { slug: true, status: true, memberOnly: true, weave: true, state: true, productType: true, fabric: true } },
        weaver: { select: { slug: true, state: true, specialities: true } },
      },
    }),
    getStrings(),
    hiddenContent(),
    campaignOfContent(),
    getDb().heroTagline.findMany({ where: { paused: false }, orderBy: { headline: "asc" }, select: { headline: true, body: true } }),
  ]);

  const onSale = rows.filter(
    (r) => !hidden.has(`banner:${r.id}`) && (!r.product || (r.product.status === publicProducts.status && r.product.memberOnly === false)),
  );
  // The hero says "saree", so it only shows saree slides (any fabric). If none qualify, show what is on sale rather than an empty hero.
  const sarees = onSale.filter((r) => r.product && isSareeSlide(r.product));
  const sellable = sarees.length > 0 ? sarees : onSale;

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
      campaignId: campaigns.get(`banner:${r.id}`) ?? null,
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
  const slides = ids.flatMap((id) => resolved.get(id) ?? []);
  // With no stored lines the slide keeps its own words.
  const lines = pickLines(taglines.length, slides.length, now);
  return slides.map((slide, i) => (lines.length > 0 ? { ...slide, headline: taglines[lines[i]].headline, body: taglines[lines[i]].body } : slide));
}
