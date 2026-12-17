import { describe, expect, it } from "vitest";
import {
  buildFacets,
  compareSizes,
  filterProducts,
  listingHref,
  pageOf,
  parseBand,
  parseListingQuery,
  priceBands,
  sortProducts,
  type ListingProduct,
} from "@/modules/storefront/listing-query";

let n = 0;
function product(over: Partial<ListingProduct> & { prices?: [string, string, number][] }): ListingProduct {
  n += 1;
  const { prices = [["", "", 500_000]], ...rest } = over;
  return {
    id: `id-${String(n).padStart(3, "0")}`,
    code: `HH-${n}`,
    slug: `p-${n}`,
    name: `Product ${n}`,
    description: null,
    categorySlugs: ["sarees", "sarees-silk"],
    categoryName: "Silk Sarees",
    collections: [],
    weave: "Kanjeevaram",
    state: "Tamil Nadu",
    region: "South India",
    fabric: "Silk",
    occasion: "Wedding",
    craft: "Handloom weaving",
    artisan: { slug: "kavitha", name: "Kavitha Elango" },
    publishedAt: n,
    variants: prices.map(([colour, size, pricePaise], i) => ({ id: `v${n}-${i}`, sku: `S${n}-${i}`, colour, size, pricePaise })),
    ...rest,
  };
}

const q = (raw: Record<string, string | string[]>) => parseListingQuery(raw);

describe("reading the address", () => {
  it("ignores unknown sorts, malformed bands and over-long values", () => {
    const query = q({ sort: "sideways", price: ["abc", "5000-2000", "2000-5000"], weave: "x".repeat(500), cursor: "" });
    expect(query.sort).toBe("featured");
    expect(query.facets.price).toEqual(["2000-5000"]);
    expect(query.facets.weave).toEqual([]);
    expect(query.cursor).toBeNull();
  });
  it("takes repeated values and drops duplicates", () => {
    expect(q({ weave: ["Banarasi", "Banarasi", "Chanderi"] }).facets.weave).toEqual(["Banarasi", "Chanderi"]);
  });
  it("round-trips through an address", () => {
    const query = q({ weave: "Kanjeevaram", fabric: "Silk", sort: "price-asc", q: "maroon  saree" });
    expect(listingHref("/products", query)).toBe("/products?q=maroon+saree&weave=Kanjeevaram&fabric=Silk&sort=price-asc");
    expect(listingHref("/products", q({}))).toBe("/products");
  });
  it("reads bands", () => {
    expect(parseBand("2000-5000")).toEqual({ from: 2000, to: 5000 });
    expect(parseBand("10000-")).toEqual({ from: 10000, to: null });
    expect(parseBand("5000-5000")).toBeNull();
  });
});

describe("filtering", () => {
  const silk = product({ weave: "Kanjeevaram", fabric: "Silk" });
  const cotton = product({ weave: "Jamdani", fabric: "Cotton", state: "West Bengal" });
  const chanderi = product({ weave: "Chanderi", fabric: "Silk Cotton", state: "Madhya Pradesh" });
  const all = [silk, cotton, chanderi];

  it("is OR within a facet and AND between facets", () => {
    expect(filterProducts(all, q({ weave: ["Kanjeevaram", "Jamdani"] }))).toEqual([silk, cotton]);
    expect(filterProducts(all, q({ weave: ["Kanjeevaram", "Jamdani"], fabric: "Silk" }))).toEqual([silk]);
  });
  it("finds Kanjeevaram silk and nothing for a pair that does not exist", () => {
    expect(filterProducts(all, q({ weave: "Kanjeevaram", fabric: "Silk" }))).toEqual([silk]);
    expect(filterProducts(all, q({ weave: "Kanjeevaram", fabric: "Cotton" }))).toEqual([]);
  });
  it("searches every word across name, weave, state and maker", () => {
    expect(filterProducts(all, q({ q: "jamdani bengal" }))).toEqual([cotton]);
    expect(filterProducts(all, q({ q: "kavitha cotton" })).length).toBe(2);
    expect(filterProducts(all, q({ q: "nothing here" }))).toEqual([]);
  });
  it("includes products in a category's children", () => {
    const blouse = product({ categorySlugs: ["blouses"] });
    expect(filterProducts([silk, blouse], q({ category: "sarees" }))).toEqual([silk]);
    expect(filterProducts([silk, blouse], q({ category: "blouses" }))).toEqual([blouse]);
  });
  it("matches size, colour and price on the same variant", () => {
    // Medium exists only in Red, and Red-M is expensive: a "Blue, size M" search finds nothing.
    const kurta = product({ prices: [["Blue", "S", 200_000], ["Blue", "M", 200_000], ["Red", "M", 900_000]] });
    expect(filterProducts([kurta], q({ colour: "Blue", size: "M" }))).toEqual([kurta]);
    expect(filterProducts([kurta], q({ colour: "Red", size: "S" }))).toEqual([]);
    expect(filterProducts([kurta], q({ colour: "Red", price: "0-5000" }))).toEqual([]);
    expect(filterProducts([kurta], q({ colour: "Red", price: "5000-10000" }))).toEqual([kurta]);
  });
  it("counts a product once however many of its variants match", () => {
    const kurta = product({ prices: [["Blue", "S", 100], ["Blue", "M", 100], ["Blue", "L", 100]] });
    const facets = buildFacets([kurta], q({}), priceBands([2000]));
    expect(facets.find((f) => f.key === "colour")?.options).toEqual([{ value: "Blue", label: "Blue", count: 1, selected: false }]);
  });
  it("treats a band's upper end as exclusive", () => {
    const edge = product({ prices: [["", "", 500_000]] }); // exactly ₹5,000
    expect(filterProducts([edge], q({ price: "2000-5000" }))).toEqual([]);
    expect(filterProducts([edge], q({ price: "5000-10000" }))).toEqual([edge]);
  });
});

describe("facet counts", () => {
  const a = product({ weave: "Kanjeevaram", fabric: "Silk" });
  const b = product({ weave: "Banarasi", fabric: "Silk" });
  const c = product({ weave: "Jamdani", fabric: "Cotton" });

  it("shows what adding a value would leave, without counting the facet's own choice", () => {
    const fabric = buildFacets([a, b, c], q({ weave: "Kanjeevaram" }), priceBands([2000])).find((f) => f.key === "fabric");
    expect(fabric?.options.map((o) => [o.value, o.count])).toEqual([["Cotton", 0], ["Silk", 1]]);
    const weave = buildFacets([a, b, c], q({ weave: "Kanjeevaram" }), priceBands([2000])).find((f) => f.key === "weave");
    // The weave facet ignores its own selection, so the other weaves remain choices.
    expect(weave?.options.map((o) => [o.value, o.count, o.selected])).toEqual([["Banarasi", 1, false], ["Jamdani", 1, false], ["Kanjeevaram", 1, true]]);
  });
  it("builds bands from the boundaries in settings", () => {
    expect(priceBands([5000, 2000, 10000])).toEqual([{ from: 0, to: 2000 }, { from: 2000, to: 5000 }, { from: 5000, to: 10000 }, { from: 10000, to: null }]);
  });
  it("orders sizes S M L XL, then numbers", () => {
    expect(["XL", "40", "M", "34", "S", "L"].sort(compareSizes)).toEqual(["S", "M", "L", "XL", "34", "40"]);
  });
});

describe("order and pages", () => {
  const cheap = product({ prices: [["", "", 100_000]], name: "Zed" });
  const dear = product({ prices: [["", "", 900_000]], name: "Amber" });
  const twin = product({ prices: [["", "", 100_000]], name: "Mid" });

  it("sorts by price with the id as the tie-break, so equal prices never swap places", () => {
    const sorted = sortProducts([twin, dear, cheap], q({ sort: "price-asc" })).map((p) => p.name);
    expect(sorted).toEqual(["Zed", "Mid", "Amber"]);
    expect(sortProducts([cheap, twin, dear], q({ sort: "price-asc" })).map((p) => p.name)).toEqual(sorted);
    expect(sortProducts([cheap, dear], q({ sort: "price-desc" }))[0]).toBe(dear);
    expect(sortProducts([cheap, dear], q({ sort: "name" }))[0]).toBe(dear);
  });
  it("shows the newest first by default", () => {
    expect(sortProducts([cheap, dear, twin], q({})).map((p) => p.name)).toEqual(["Mid", "Amber", "Zed"]);
  });
  it("adds one page at a time and remembers how far it got", () => {
    const items = Array.from({ length: 7 }, (_, i) => ({ id: `i${i}` }));
    const first = pageOf(items, null, 3);
    expect([first.shown.length, first.nextCursor]).toEqual([3, "i2"]);
    const second = pageOf(items, first.nextCursor, 3);
    expect([second.shown.length, second.nextCursor]).toEqual([6, "i5"]);
    const last = pageOf(items, second.nextCursor, 3);
    expect([last.shown.length, last.nextCursor]).toEqual([7, null]);
    // A cursor for a product that is no longer in the results falls back to the first page.
    expect(pageOf(items, "gone", 3).shown.length).toBe(3);
  });
});

describe("the order inside a collection", () => {
  const inEdit = (id: string, position: number, publishedAt: number) => product({ id, code: id, publishedAt, collections: [{ slug: "edit", name: "Edit", position }] });
  const list = [inEdit("new", 1, 2), inEdit("old", 0, 1)];

  it("leads the featured sort there, and nowhere else", () => {
    expect(sortProducts(list, parseListingQuery({ collection: "edit" })).map((p) => p.id)).toEqual(["old", "new"]);
    expect(sortProducts(list, parseListingQuery({})).map((p) => p.id)).toEqual(["new", "old"]);
  });
});

describe("a menu section's scope", () => {
  const saree = product({ categorySlugs: ["sarees", "sarees-silk"], weave: "Kanjeevaram" });
  const shawl = product({ categorySlugs: ["accessories", "accessories-shawls"], weave: "Rong Lepcha-inspired" });
  it("keeps a weave link inside Sarees from showing other products", () => {
    expect(filterProducts([saree, shawl], q({ category: "sarees" })).map((p) => p.id)).toEqual([saree.id]);
  });
  it("shows everything except sarees for Ethnic Wear, and keeps that in the address", () => {
    const query = q({ not: "sarees", fabric: "Silk" });
    expect(filterProducts([saree, shawl], query).map((p) => p.id)).toEqual([shawl.id]);
    expect(listingHref("/products", query)).toBe("/products?not=sarees&fabric=Silk");
  });
});

describe("the order of categories in a mixed listing", () => {
  const inCat = (id: string, slugs: string[], publishedAt: number) => product({ id, code: id, publishedAt, categorySlugs: slugs });
  const mixed = [
    inCat("stole", ["accessories", "accessories-stoles"], 9),
    inCat("shirt", ["men", "men-shirts"], 8),
    inCat("blouse", ["blouses"], 7),
    inCat("silk-old", ["sarees", "sarees-silk-sarees"], 1),
    inCat("silk-new", ["sarees", "sarees-silk-sarees"], 2),
    inCat("kurta", ["women", "women-kurtas"], 6),
    inCat("cotton", ["sarees", "sarees-cotton-sarees"], 5),
    inCat("other", ["sarees", "sarees-silk-cotton-sarees"], 10),
  ];
  it("groups Featured by category, newest first inside each group", () => {
    expect(sortProducts(mixed, parseListingQuery({})).map((p) => p.id)).toEqual(["silk-new", "silk-old", "other", "cotton", "kurta", "blouse", "shirt", "stole"]);
  });
  it("leaves an explicit sort alone", () => {
    expect(sortProducts(mixed, parseListingQuery({ sort: "newest" }))[0].id).toBe("other");
  });
});
