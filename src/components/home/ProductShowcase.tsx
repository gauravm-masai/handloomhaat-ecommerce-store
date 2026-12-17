import Link from "next/link";
import { ProductCard } from "@/components/ui/ProductCard";
import { Tabs } from "@/components/ui/Tabs";
import { h2, line, section } from "./styles";
import { QuickView, type QuickViewCopy } from "@/components/shop/QuickView";
import type { ListingCard as Card } from "@/modules/storefront/listing";

type Copy = {
  heading: string;
  arrivals: string;
  picks: string;
  tabsLabel: string;
  from: string;
  shopAll: { label: string; href: string };
  quick: QuickViewCopy;
};

/** "In the shop": new arrivals from publication order, editor's picks from curated placements. */
export function ProductShowcase({ arrivals, picks, copy }: { arrivals: Card[]; picks: Card[]; copy: Copy }) {
  const items = [
    { id: "arrivals", label: copy.arrivals, products: arrivals },
    { id: "picks", label: copy.picks, products: picks },
  ].filter((i) => i.products.length > 0);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="home-shop" id="shop" className={section}>
      <Tabs
        label={copy.tabsLabel}
        variant="line"
        hashes={{ "#shop": "arrivals" }}
        lead={
          <h2 id="home-shop" className={h2}>
            {copy.heading}
          </h2>
        }
        trail={
          <Link href={copy.shopAll.href} className={line}>
            {copy.shopAll.label}
          </Link>
        }
        items={items.map((i) => ({
          id: i.id,
          label: i.label,
          panel: (
            <ul className="grid grid-cols-2 gap-x-5 gap-y-[30px] lg:grid-cols-4">
              {i.products.map((p) => (
                <li key={p.id}>
                  <ProductCard product={p} fromLabel={copy.from} variant="home" action={<QuickView card={p} copy={copy.quick} />} />
                </li>
              ))}
            </ul>
          ),
        }))}
      />
    </section>
  );
}
