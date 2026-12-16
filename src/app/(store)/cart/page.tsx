import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CartView } from "@/components/cart/CartView";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { FunnelStep } from "@/components/shop/FunnelStep";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { MAX_QUANTITY } from "@/modules/cart/config";
import { getCart } from "@/modules/cart/service";
import { getStrings } from "@/modules/content/strings";

// A private page: it is read on every request and never shared between shoppers.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your bag" };

export default async function CartPage() {
  const customerId = await getShopperId();
  // A guest signs in and comes back to the bag.
  if (!customerId) redirect("/login?next=/cart");

  const [s, cart] = await Promise.all([getStrings(), getCart(customerId)]);
  const shop = s.link("pdp.back.fallback");

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("cart.crumb.label")}
        items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("cart.crumb") }]}
      />
      <FunnelStep step="CART" />
      <CartView cart={cart} copy={s.group("cart")} max={MAX_QUANTITY} shopHref={shop.href} />
    </Container>
  );
}
