import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckoutForm, type SummaryLine } from "@/components/checkout/CheckoutForm";
import { progressLabels } from "@/components/checkout/progress-labels";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { FunnelStep } from "@/components/shop/FunnelStep";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { stitchingSummary } from "@/modules/cart/config";
import { getCart } from "@/modules/cart/service";
import { getCheckoutPage } from "@/modules/checkout/service";
import { mediaUrl } from "@/modules/content/media";
import { thumbnailSrcSet } from "@/modules/storefront/picture";
import { getStrings } from "@/modules/content/strings";

// Private and priced on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/checkout");

  const [s, page] = await Promise.all([getStrings(), getCheckoutPage(customerId)]);
  // Nothing to buy, or something that can no longer be bought: back to the bag, which explains both.
  if (!page.ok) redirect("/cart");
  // A price moved since the shopper added a piece: the bag asks them to accept it first.
  if ((await getCart(customerId)).needsReview) redirect("/cart");

  const lines: SummaryLine[] = page.pricing.lines.map((l) => ({
    id: l.cartLineId,
    name: l.name,
    imageUrl: l.imageKey ? mediaUrl(l.imageKey) : null,
    imageSrcSet: l.imageKey ? thumbnailSrcSet(l.imageKey) : undefined,
    colour: l.colour,
    size: l.size,
    stitching: stitchingSummary(l.config.stitching),
    customColour: l.config.customColour,
    quantity: l.quantity,
    totalPaise: l.totalPaise,
    sleeveless: l.sleeveless,
    needsMeasurements: l.config.stitching !== null && !l.config.measurements,
  }));

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("checkout.crumb.label")}
        items={[
          { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href },
          { label: s.text("cart.crumb"), href: "/cart" },
          { label: s.text("checkout.crumb") },
        ]}
      />
      <h1 className="type-page-title mb-6 text-peacock">{s.text("checkout.title")}</h1>
      <FunnelStep step="CHECKOUT" />
      <CheckoutForm
        summary={{ lines, benefits: page.benefits, deliveryLabel: page.deliveryLabel }}
        saved={page.addresses}
        copy={s.group("checkout")}
        bagHref="/cart"
        progress={progressLabels(s)}
      />
    </Container>
  );
}
