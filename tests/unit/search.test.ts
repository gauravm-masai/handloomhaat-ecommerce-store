import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseMatches } from "@/modules/search/rules";
import { alternatives, buildFacets, filterProducts, listingHref, parseListingQuery, priceBands, rangeInvalid, sortProducts, type ListingProduct } from "@/modules/storefront/listing-query";
import { parseSearch } from "@/modules/storefront/search-query";

let n = 0;
function product(over: Partial<ListingProduct> & { prices?: [string, number][] } = {}): ListingProduct {
  n += 1;
  const { prices = [["Red", 500_000]], ...rest } = over;
  return {
    id: `id-${String(n).padStart(3, "0")}`,
    code: `HH-${String(n).padStart(3, "0")}`,
    slug: `p-${n}`,
    name: `Product ${n}`,
    description: "Embroidered",
    categorySlugs: ["sarees"],
    categoryName: "Sarees",
    collections: [],
    weave: "Chanderi",
    state: "Madhya Pradesh",
    region: "Central India",
    fabric: "Cotton",
    occasion: "Festive",
    craft: "Handloom weaving",
    artisan: null,
    publishedAt: n,
    variants: prices.map(([colour, pricePaise], i) => ({ id: `v${n}-${i}`, sku: `S${n}-${i}`, colour, size: "", pricePaise })),
    ...rest,
  };
}

const q = (raw: Record<string, string>) => parseListingQuery(raw);
const names = (list: ListingProduct[]) => list.map((p) => p.name);

describe("reading typed words", () => {
  it("turns price phrases and rupee formats into limits", () => {
    expect(parseSearch("Cotton saris under ₹5,000")).toMatchObject({ words: ["cotton", "saree"], max: { rupees: 5000, inclusive: false } });
    expect(parseSearch("up to Rs. 5k").max).toEqual({ rupees: 5000, inclusive: true });
    expect(parseSearch("above INR 2000").min).toEqual({ rupees: 2000, inclusive: false });
    expect(parseSearch("between 1,000 and 2,000")).toMatchObject({ words: [], min: { rupees: 1000, inclusive: true }, max: { rupees: 2000, inclusive: true } });
  });
  it("folds spellings, drops filler and sets season and weight words aside", () => {
    expect(parseSearch("show me a lightweight summer wedding Kanjivaram sari")).toMatchObject({ words: ["wedding", "kanjeevaram", "saree"], unknown: ["lightweight", "summer"] });
  });
});

describe("matching", () => {
  it("treats under as exclusive and up to as inclusive", () => {
    const list = [product({ name: "Below", prices: [["Red", 499_900]] }), product({ name: "Exactly", prices: [["Red", 500_000]] })];
    expect(names(filterProducts(list, q({ q: "sarees under 5000" })))).toEqual(["Below"]);
    expect(names(filterProducts(list, q({ q: "sarees up to 5000" })))).toEqual(["Below", "Exactly"]);
  });
  it("needs colour and price on the same variant", () => {
    const list = [product({ prices: [["Red", 900_000], ["Blue", 300_000]] })];
    expect(filterProducts(list, q({ q: "red under 5000" }))).toHaveLength(0);
    expect(filterProducts(list, q({ q: "blue under 5000" }))).toHaveLength(1);
    expect(filterProducts(list, q({ colour: "Red", max: "5000" }))).toHaveLength(0);
  });
  it("matches the start of a word, not the middle", () => {
    const list = [product({ name: "Embroidered Stole", prices: [["Blue", 100_000]] })];
    expect(filterProducts(list, q({ q: "red" }))).toHaveLength(0);
    expect(filterProducts(list, q({ q: "embro" }))).toHaveLength(1);
  });
  it("includes both ends of the price range, and sets aside a range that is back to front", () => {
    const list = [product({ prices: [["Red", 200_000]] })];
    expect(filterProducts(list, q({ min: "2000", max: "2000" }))).toHaveLength(1);
    const wrong = q({ min: "9000", max: "1000" });
    expect(rangeInvalid(wrong)).toBe(true);
    expect(filterProducts(list, wrong)).toHaveLength(1);
    expect(listingHref("/products", q({ min: "10", max: "20" }))).toBe("/products?min=10&max=20");
    expect(q({ min: "-5", max: "abc" })).toMatchObject({ min: null, max: null });
  });
  it("counts facets from the same matching variants", () => {
    const list = [product({ prices: [["Red", 900_000], ["Blue", 300_000]] })];
    const colours = buildFacets(list, q({ q: "under 5000" }), priceBands([5000])).find((g) => g.key === "colour");
    expect(colours?.options).toMatchObject([{ value: "Blue", count: 1 }, { value: "Red", count: 0 }]);
  });
});

describe("order", () => {
  const list = [product({ name: "Silk Route", publishedAt: 1 }), product({ name: "Plain", publishedAt: 9, fabric: "Silk" })];
  it("puts a name match first by relevance, and the latest first by newest", () => {
    expect(names(sortProducts(list, q({ q: "silk" })))).toEqual(["Silk Route", "Plain"]);
    expect(names(sortProducts(list, q({ q: "silk", sort: "newest" })))).toEqual(["Plain", "Silk Route"]);
  });
  it("orders by units sold", () => {
    expect(names(sortProducts(list, q({ sort: "popular" }), new Map([[list[0].id, 3]])))).toEqual(["Silk Route", "Plain"]);
  });
});

describe("near matches", () => {
  const list = [
    product({ name: "Dear wedding", occasion: "Wedding", prices: [["Red", 2_000_000]] }),
    product({ name: "Within budget", prices: [["Red", 400_000]] }),
    product({ name: "Unrelated", occasion: "Casual", fabric: "Wool", categoryName: "Shawls", prices: [["Grey", 2_000_000]] }),
  ];
  it("offers those within budget first, names what differs and drops those that meet nothing", () => {
    const found = alternatives(list, q({ q: "wedding cotton under 10000" }));
    expect(found.map((f) => f.product.name)).toEqual(["Within budget", "Dear wedding"]);
    expect(found[0].missed).toEqual([{ kind: "word", value: "wedding" }]);
    expect(found[1].missed).toEqual([{ kind: "price" }]);
  });
  it("offers nothing for words nothing has", () => {
    expect(alternatives(list, q({ q: "xyzzy" }))).toEqual([]);
  });
});

describe("the AI's answer to a picture", () => {
  const known = new Set(["A", "B", "C"]);
  it("keeps only known, confident picks with fixed words", () => {
    const reply = JSON.stringify({
      picks: [
        { code: "A", confidence: "high", alike: ["colour", "a lovely drape"] },
        { code: "NOT-THERE", confidence: "high", alike: ["colour"] },
        { code: "B", confidence: "low", alike: ["colour"] },
        { code: "A", confidence: "high", alike: ["motif"] },
        { code: "C", confidence: "medium", alike: [] },
      ],
    });
    expect(parseMatches(reply, known)).toEqual([{ code: "A", alike: ["colour"] }]);
  });
  it("rejects an answer it cannot read", () => {
    expect(parseMatches("Sure! Here are some", known)).toBeNull();
  });
});

describe("search wording", () => {
  const keys = new Set((JSON.parse(readFileSync("data/content/strings.json", "utf8")) as { key: string }[]).map((r) => r.key));
  it("has every key the search controls ask for", () => {
    const wanted = ["SearchBox", "ImageSearch", "RangeFilters"].flatMap((file) =>
      [...readFileSync(`src/components/shop/${file}.tsx`, "utf8").matchAll(/\bt\(\s*"([\w.-]+)"/g)].map((m) => m[1]),
    );
    const built = [
      ...["1", "2", "3"].map((k) => `example.${k}`),
      ...["colour", "motif", "texture", "silhouette"].map((k) => `image.trait.${k}`),
      ...["photo", "consent", "unavailable", "invalid", "signin", "expired"].map((k) => `error.${k}`),
      ...["price", "category", "collection"].map((k) => `differs.${k}`),
    ];
    expect([...wanted, ...built].filter((k) => !keys.has(`search.${k}`))).toEqual([]);
    expect(["newest", "popular", "relevance"].filter((k) => !keys.has(`listing.sort.${k}`))).toEqual([]);
  });
});
