import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { RecordView } from "@/components/recent/RecordView";
import { BackToShop } from "@/components/product/BackToShop";
import { ProductDetailView } from "@/components/product/ProductDetailView";
import { pluralise } from "@/lib/plural";
import { PdpReviews } from "@/components/reviews/PdpReviews";
import { MakerPanel, ProductHeading, ProductInfo, Related } from "@/components/product/ProductSections";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { FunnelStep } from "@/components/shop/FunnelStep";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { makeTranslate } from "@/lib/translate";
import { getStrings } from "@/modules/content/strings";
import { getWeaveStory } from "@/modules/weave-story/service";
import { isMember } from "@/modules/loyalty/membership";
import { getReviewsPage } from "@/modules/reviews/service";
import { parseReviewQuery } from "@/modules/reviews/rules";
import { quoteProduct } from "@/modules/pricing/actions";
import { getPolicy } from "@/modules/pricing/policy";
import { getProduct, getRelated } from "@/modules/storefront/product";
import { initialChoice, quotedVariant } from "@/modules/storefront/variants";

// Read on every request: a price, photograph or story edit shows on the next load.
export const dynamic = "force-dynamic";

type Params = { slug: string };
type SearchParams = Record<string, string | string[] | undefined>;

/** Whether the visitor has joined. A member-only piece exists only for them; for everyone else it is simply not found. */
async function viewerIsMember() {
  const customerId = await getShopperId();
  return customerId ? isMember(customerId) : false;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const product = await getProduct((await params).slug, await viewerIsMember());
  return product ? { title: product.name, description: product.description ?? undefined } : {};
}

export default async function ProductPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<SearchParams> }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const member = await viewerIsMember();
  const product = await getProduct(slug, member);
  if (!product) notFound();

  const [s, policy, related, reviews, story] = await Promise.all([getStrings(), getPolicy(), getRelated(product), getReviewsPage(slug, parseReviewQuery({}), member), getWeaveStory(product.weave, product.state)]);
  const variant = typeof query.variant === "string" ? query.variant : null;

  // The first price is worked out here, so the page is complete before any script runs.
  const choice = initialChoice(product.variants, variant);
  const shown = quotedVariant(product.variants, choice.colour, choice.size);
  const first = await quoteProduct({ slug: product.slug, sku: shown.sku, stitching: false, customColour: false });
  if (!first.ok) notFound();

  const copy = s.group("pdp");
  const t = makeTranslate(copy);
  const hasCustom = Boolean(product.stitching) || Boolean(product.customColours?.length);
  const shop = s.link("pdp.back.fallback");

  const trail = [
    { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href },
    { label: s.text("listing.crumb.shop"), href: shop.href },
    ...product.categoryTrail.map((c) => ({ label: c.name, href: `${shop.href}?category=${encodeURIComponent(c.slug)}` })),
    { label: product.name },
  ];

  return (
    <>
      <FunnelStep step="PRODUCT_VIEW" page={product.slug} />
      <RecordView productId={product.id} />
      <Container className="pb-12">
        <div className="flex flex-wrap items-center gap-x-6">
          <div className="py-4">
            <BackToShop label={s.text("pdp.back")} fallback={shop.href} />
          </div>
          <Breadcrumb label={s.text("pdp.crumb.label")} items={trail} />
        </div>
        <ProductDetailView
          product={{
            id: product.id,
            name: product.name,
            slug: product.slug,
            description: product.description,
            dimensions: product.dimensions,
            variants: product.variants,
            images: product.images,
            stitching: product.stitching,
            customColours: product.customColours,
            tryOn: product.tryOn,
            men: product.categoryTrail[0]?.name.toLowerCase() === "men",
          }}
          initialSku={variant}
          wishlistItemId={z.uuid().safeParse(query.wishlist).data}
          initialQuote={first}
          policy={policy}
          copy={copy}
          top={
            <ProductHeading
              product={product}
              copy={{
                by: s.text("pdp.maker.by"),
                stars: product.rating ? s.text("pdp.rating.stars", { average: product.rating.average.toFixed(1) }) : "",
                count: product.rating ? pluralise({ one: s.text("pdp.rating.count.one"), other: s.text("pdp.rating.count.other") }, product.rating.count) : "",
                jump: s.text("pdp.rating.jump"),
              }}
            />
          }
          bottom={
            <ProductInfo
              product={product}
              t={t}
              hasCustom={hasCustom}
              story={story && product.weave ? { heading: s.text("pdp.story.heading", { weave: product.weave }), body: story, label: s.text("pdp.story.label") } : null}
              reviews={reviews ? <PdpReviews page={reviews} s={s} /> : <p className="type-body">{s.text("pdp.reviews.none")}</p>}
            />
          }
        />
      </Container>
      {product.maker ? <MakerPanel maker={product.maker} copy={{ label: s.text("pdp.maker.label"), explore: s.text("pdp.maker.explore") }} /> : null}
      <Related cards={related} heading={s.text("pdp.related.heading")} from={s.text("common.from")} />
    </>
  );
}
