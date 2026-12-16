// Product and craft demand (PRD-08 J04). Everything is taken from the order line
// as it was bought. Pure, so it is tested without a database. Money is paise.

export const DIMENSIONS = [
  { key: "category", label: "Category", all: "All categories" },
  { key: "weave", label: "Weave", all: "All weaves" },
  { key: "fabric", label: "Fabric", all: "All fabrics" },
  { key: "state", label: "State of origin", all: "All states" },
  { key: "maker", label: "Artisan", all: "All artisans" },
] as const;
export type Dimension = (typeof DIMENSIONS)[number]["key"];

export const UNKNOWN = "Not recorded";
export const PAGE_SIZE = 10;

export type SoldLine = {
  productId: string;
  name: string;
  at: Date;
  category: string;
  weave: string;
  fabric: string;
  state: string;
  makerId: string;
  maker: string;
  quantity: number;
  basePaise: number;
  discountPaise: number;
  pointsPaise: number;
  colourPaise: number;
  stitchingPaise: number;
  couponPaise: number;
  colour: boolean;
  stitched: boolean;
};

export type ProductQuery = Partial<Record<Dimension, string>> & { sort?: string; page?: string };

const valueOf = (line: SoldLine, key: Dimension) => (key === "maker" ? line.makerId : line[key]);
/** What the piece itself sold for: after its discounts and points, before extra services. */
const merchandise = (line: SoldLine) => line.basePaise - line.discountPaise - line.pointsPaise;

export function summarise(lines: SoldLine[], query: ProductQuery) {
  const filters = Object.fromEntries(DIMENSIONS.map((d) => [d.key, query[d.key] ?? ""])) as Record<Dimension, string>;
  const sort: "units" | "value" = query.sort === "value" ? "value" : "units";
  const newest = [...lines].sort((a, b) => b.at.getTime() - a.at.getTime());

  // Every choice seen in the period, plus one already chosen that the new dates no longer hold.
  const options = Object.fromEntries(
    DIMENSIONS.map(({ key }) => {
      const found = new Map<string, string>();
      for (const line of newest) if (!found.has(valueOf(line, key))) found.set(valueOf(line, key), line[key]);
      if (filters[key] && !found.has(filters[key])) found.set(filters[key], key === "maker" ? "Chosen artisan" : filters[key]);
      return [key, [...found].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))];
    }),
  ) as Record<Dimension, { value: string; label: string }[]>;

  const matching = newest.filter((line) => DIMENSIONS.every(({ key }) => !filters[key] || valueOf(line, key) === filters[key]));
  const sum = (pick: (l: SoldLine) => number, rows: SoldLine[] = matching) => rows.reduce((total, l) => total + pick(l), 0);
  const units = (test: (l: SoldLine) => boolean) => sum((l) => (test(l) ? l.quantity : 0));

  // One row per product, under the names it was last sold with.
  const products = new Map<string, { productId: string; name: string; weave: string; maker: string; units: number; paise: number }>();
  for (const line of matching) {
    const row = products.get(line.productId) ?? { productId: line.productId, name: line.name, weave: line.weave, maker: line.maker, units: 0, paise: 0 };
    row.units += line.quantity;
    row.paise += merchandise(line);
    products.set(line.productId, row);
  }
  const ranked = [...products.values()].sort(
    (a, b) => (sort === "value" ? b.paise - a.paise || b.units - a.units : b.units - a.units || b.paise - a.paise) || a.name.localeCompare(b.name),
  );
  const pages = Math.max(1, Math.ceil(ranked.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(query.page)) || 1));

  const money = {
    merchandisePaise: sum(merchandise),
    colourPaise: sum((l) => l.colourPaise),
    stitchingPaise: sum((l) => l.stitchingPaise),
    couponPaise: sum((l) => l.couponPaise),
  };
  return {
    filters,
    filtered: Object.values(filters).some(Boolean),
    sort,
    options,
    rows: ranked.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row, i) => ({ rank: (page - 1) * PAGE_SIZE + i + 1, ...row })),
    total: ranked.length,
    page,
    pages,
    units: units(() => true),
    personalised: units((l) => l.colour || l.stitched),
    customColour: units((l) => l.colour),
    stitched: units((l) => l.stitched),
    both: units((l) => l.colour && l.stitched),
    ...money,
    bookedPaise: money.merchandisePaise + money.colourPaise + money.stitchingPaise - money.couponPaise,
  };
}
export type ProductSummary = ReturnType<typeof summarise>;
