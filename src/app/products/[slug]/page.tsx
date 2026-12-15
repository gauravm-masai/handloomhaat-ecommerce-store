import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackToShop } from "@/components/product/BackToShop";
import { ProductDetailView } from "@/components/product/ProductDetailView";
import { MakerPanel, ProductHeading, ProductInfo, Related } from "@/components/product/ProductSections";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import { makeTranslate } from "@/lib/translate";
import { getStrings } from "@/modules/content/strings";
import { quoteProduct } from "@/modules/pricing/actions";
import { getPolicy } from "@/modules/pricing/policy";
import { getProduct, getRelated } from "@/modules/storefront/product";
import { initialChoice, quotedVariant } from "@/modules/storefront/variants";

// Read on every request: a price, photograph or story edit shows on the next load.
export const dynamic = "force-dynamic";

type Params = { slug: string };
type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  return product ? { title: product.name, description: product.description ?? undefined } : {};
}

export default async function ProductPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<SearchParams> }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const product = await getProduct(slug);
  if (!product) notFound();

  const [s, policy, related] = await Promise.all([getStrings(), getPolicy(), getRelated(product)]);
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
      <Container className="pb-12">
        <div className="flex flex-wrap items-center gap-x-6">
          <div className="py-4">
            <BackToShop label={s.text("pdp.back")} fallback={shop.href} />
          </div>
          <Breadcrumb label={s.text("pdp.crumb.label")} items={trail} />
        </div>
        <ProductDetailView
          product={{
            slug: product.slug,
            description: product.description,
            dimensions: product.dimensions,
            variants: product.variants,
            images: product.images,
            stitching: product.stitching,
            customColours: product.customColours,
          }}
          initialSku={variant}
          initialQuote={first}
          policy={policy}
          copy={copy}
          top={
            <ProductHeading
              product={product}
              copy={{
                by: s.text("pdp.maker.by"),
                rating: product.rating ? s.text("pdp.rating", { average: product.rating.average.toFixed(1), n: product.rating.count }) : "",
              }}
            />
          }
          bottom={
            <ProductInfo
              product={product}
              t={t}
              hasCustom={hasCustom}
              reviewsLine={product.rating ? s.text("pdp.rating", { average: product.rating.average.toFixed(1), n: product.rating.count }) : s.text("pdp.reviews.none")}
            />
          }
        />
      </Container>
      {product.maker ? <MakerPanel maker={product.maker} copy={{ label: s.text("pdp.maker.label"), explore: s.text("pdp.maker.explore") }} /> : null}
      <Related cards={related} heading={s.text("pdp.related.heading")} from={s.text("common.from")} />
    </>
  );
}
