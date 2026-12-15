import { Container } from "@/components/ui/Container";
import { ProductCard } from "@/components/ui/ProductCard";
import { Tabs } from "@/components/ui/Tabs";
import { SectionHeading } from "./SectionHeading";
import type { ProductCard as Card } from "@/modules/storefront/catalogue";

type Copy = {
  heading: string;
  arrivals: string;
  picks: string;
  tabsLabel: string;
  from: string;
  shopAll: { label: string; href: string };
};

/** "In the shop": new arrivals from publication order, editor's picks from curated placements. */
export function ProductShowcase({ arrivals, picks, copy }: { arrivals: Card[]; picks: Card[]; copy: Copy }) {
  const items = [
    { id: "arrivals", label: copy.arrivals, products: arrivals },
    { id: "picks", label: copy.picks, products: picks },
  ].filter((i) => i.products.length > 0);
  if (items.length === 0) return null;
  return (
    <Container as="section" aria-labelledby="home-shop" id="shop" className="scroll-mt-24 py-12 lg:py-16">
      <SectionHeading id="home-shop" title={copy.heading} link={copy.shopAll} />
      <Tabs
        label={copy.tabsLabel}
        items={items.map((i) => ({
          id: i.id,
          label: i.label,
          panel: (
            <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4 lg:gap-6">
              {i.products.map((p) => (
                <li key={p.id}>
                  <ProductCard product={p} fromLabel={copy.from} />
                </li>
              ))}
            </ul>
          ),
        }))}
      />
    </Container>
  );
}
