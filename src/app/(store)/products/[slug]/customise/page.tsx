import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Studio } from "@/components/studio/Studio";
import type { Draft } from "@/components/studio/types";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { getStudioLine, listProfiles } from "@/modules/cart/studio";
import { hasAiConsent } from "@/modules/ai/consent";
import { remainingToday } from "@/modules/ai/quota";
import { getStrings } from "@/modules/content/strings";
import { isMember } from "@/modules/loyalty/membership";
import { quoteProduct } from "@/modules/pricing/actions";
import { getPolicy } from "@/modules/pricing/policy";
import { getProduct } from "@/modules/storefront/product";
import { eligibility } from "@/modules/tryon/service";
import { initialChoice, quotedVariant } from "@/modules/storefront/variants";

// Private to the signed-in shopper and read on every request: options, prices and profiles are never cached.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Customisation studio", robots: { index: false } };

type SearchParams = Record<string, string | string[] | undefined>;

export default async function CustomisePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const variantParam = typeof query.variant === "string" ? query.variant : null;
  const lineId = z.uuid().safeParse(query.line).data ?? null;

  // The studio is for signed-in shoppers: they come back to exactly this page after signing in.
  const customerId = await getShopperId();
  if (!customerId) {
    const here = new URLSearchParams({ ...(variantParam ? { variant: variantParam } : {}), ...(lineId ? { line: lineId } : {}) }).toString();
    const back = `/products/${slug}/customise${here ? `?${here}` : ""}`;
    redirect(`/login?next=${encodeURIComponent(back)}`);
  }

  const product = await getProduct(slug, await isMember(customerId));
  if (!product) notFound();
  // A ready piece has nothing to customise: it goes straight back to its page.
  if (!product.stitching && product.customColours === null) redirect(`/products/${slug}`);

  // Editing: the line must be this shopper's and be for this product.
  const line = lineId ? await getStudioLine(customerId, lineId) : null;
  if (lineId && (!line || line.slug !== slug)) notFound();

  const [s, policy, profiles, aiConsent, allowance, who] = await Promise.all([getStrings(), getPolicy(), listProfiles(customerId), hasAiConsent(customerId), remainingToday(customerId), eligibility(customerId)]);
  const config = line?.config;
  const choice = initialChoice(product.variants, line?.sku ?? variantParam);
  const sku = quotedVariant(product.variants, choice.colour, choice.size).sku;
  const stitchOn = Boolean(config?.stitching) && product.stitching !== null;
  const shade = product.customColours !== null ? (config?.customColour ?? "") : "";
  const profile = config?.profile && profiles.find((p) => p.id === config.profile?.id);

  const draft: Draft = {
    sku,
    shade,
    stitchOn,
    stitch: stitchOn ? Object.fromEntries(Object.entries(config?.stitching ?? {}).filter((e): e is [string, string] => typeof e[1] === "string")) : {},
    profileId: profile ? profile.id : null,
    values: !profile && config?.measurements ? Object.fromEntries(Object.entries(config.measurements).map(([k, q]) => [k, String(q / 4)])) : {},
    saveAs: "",
    note: config?.note ?? "",
  };

  const first = await quoteProduct({ slug, sku, stitching: stitchOn, customColour: shade !== "" });
  if (!first.ok) notFound();

  const home = s.link("listing.crumb.home");
  const shop = s.link("pdp.back.fallback");
  const copy = s.group("studio");

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("pdp.crumb.label")}
        items={[
          { label: home.label, href: home.href },
          { label: s.text("listing.crumb.shop"), href: shop.href },
          { label: product.name, href: `/products/${product.slug}?variant=${encodeURIComponent(sku)}` },
          { label: copy.eyebrow },
        ]}
      />
      <Studio
        product={{
          name: product.name,
          slug: product.slug,
          facts: [product.weave, product.fabric, product.state].filter(Boolean).join(" · "),
          variants: product.variants,
          photos: product.images.map((i) => ({ variantId: i.variantId, url: i.fullUrl ?? i.url, alt: i.alt })),
          stitching: product.stitching,
          customColours: product.customColours,
          tryOn: product.tryOn && who === "ok",
        }}
        draft={draft}
        lineId={line?.id ?? null}
        profiles={profiles}
        policy={policy}
        copy={copy}
        measureCopy={s.group("checkout")}
        ai={{ consent: aiConsent, available: Boolean(process.env.GEMINI_API_KEY), limit: allowance.limit, left: allowance.left }}
        initialQuote={first}
      />
    </Container>
  );
}
