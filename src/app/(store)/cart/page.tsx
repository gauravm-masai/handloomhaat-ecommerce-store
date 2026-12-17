import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CartView } from "@/components/cart/CartView";
import { CheckoutProgress } from "@/components/checkout/CheckoutProgress";
import { progressLabels } from "@/components/checkout/progress-labels";
import { SavedForLater } from "@/components/cart/SavedForLater";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { FunnelStep } from "@/components/shop/FunnelStep";
import { Container } from "@/components/ui/Container";
import { ProductCard } from "@/components/ui/ProductCard";
import { getShopperId } from "@/lib/session";
import { MAX_QUANTITY } from "@/modules/cart/config";
import { getCart } from "@/modules/cart/service";
import { NO_BENEFITS } from "@/modules/checkout/contracts";
import { previewBenefits } from "@/modules/checkout/service";
import { getStrings } from "@/modules/content/strings";
import { getPolicy } from "@/modules/pricing/policy";
import { getBagSuggestions } from "@/modules/storefront/listing";
import { getWishlist } from "@/modules/wishlist/service";

// A private page: it is read on every request and never shared between shoppers.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your bag" };

export default async function CartPage() {
  const customerId = await getShopperId();
  // A guest signs in and comes back to the bag.
  if (!customerId) redirect("/login?next=/cart");

  const [s, cart, wishlist, policy] = await Promise.all([getStrings(), getCart(customerId), getWishlist(customerId), getPolicy()]);
  // A piece withdrawn since it was saved has nothing to show here; the wishlist page explains it.
  const saved = wishlist.flatMap((e) => (e.hidden ? [] : [e]));
  const suggestions = await getBagSuggestions({ productIds: cart.productIds, weaves: cart.weaves });
  // The same server pricing the checkout uses, with no code or points chosen yet: automatic offers show here, so the
  // bag and the checkout agree on what is payable. A bag that cannot be priced (a withdrawn piece) shows no estimate.
  const priced = cart.lines.length > 0 ? await previewBenefits(customerId, NO_BENEFITS) : { ok: false as const };
  const benefits = priced.ok && priced.view.grossPaise === cart.subtotalPaise ? priced.view : null;
  const shop = s.link("pdp.back.fallback");

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("cart.crumb.label")}
        items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("cart.crumb") }]}
      />
      <FunnelStep step="CART" />
      {cart.lines.length > 0 ? <CheckoutProgress labels={progressLabels(s)} current={0} className="mt-4" /> : null}
      <CartView cart={cart} copy={s.group("cart")} max={MAX_QUANTITY} shopHref={shop.href} policy={policy} benefits={benefits} />
      <SavedForLater entries={saved} total={saved.length} copy={s.group("cart")} max={MAX_QUANTITY} />
      {suggestions.length > 0 ? (
        <section aria-labelledby="bag-suggest" className="mt-12">
          <h2 id="bag-suggest" className="type-section text-peacock">
            {s.text("cart.suggest.heading")}
          </h2>
          <ul aria-label={s.text("cart.suggest.label")} className="mt-4 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">
            {suggestions.map((card) => (
              <li key={card.id}>
                <ProductCard product={card} fromLabel={s.text("common.from")} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Container>
  );
}
