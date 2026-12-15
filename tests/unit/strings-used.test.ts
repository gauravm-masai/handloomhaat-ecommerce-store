// A page that asks for a string the database does not have shows a blank.
// This reads the listing and product pages and checks every key they use is
// in the starting content, so a typo is caught here and not by a shopper.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const roots = ["src/app/orders", "src/components/orders", "src/app/help", "src/app/returns", "src/components/support", "src/app/products", "src/components/shop", "src/components/product", "src/app/weavers", "src/components/weaver", "src/app/membership", "src/app/offers", "src/app/reviews", "src/components/membership", "src/components/reviews", "src/components/rewards", "src/components/editorial", "src/app/stories", "src/app/weaves", "src/app/regions", "src/app/lookbook"];
const keys = new Set((JSON.parse(readFileSync("data/content/strings.json", "utf8")) as { key: string }[]).map((r) => r.key));

const files = (path: string): string[] =>
  statSync(path).isFile() ? [path] : readdirSync(path).flatMap((n) => files(join(path, n)));

describe("strings the listing and product pages use", () => {
  const sources = roots.flatMap(files).filter((f) => f.endsWith(".tsx"));

  it("exist in the starting content", () => {
    const missing: string[] = [];
    for (const file of sources) {
      const text = readFileSync(file, "utf8");
      // Server code asks s.text("listing.x") and s.link("listing.x"); the product view asks t("x") for "pdp.x".
      for (const m of text.matchAll(/\bs\.(?:text|link)\(\s*"([\w.-]+)"/g)) if (!keys.has(m[1])) missing.push(`${file}: ${m[1]}`);
      if (/ProductDetailView|ProductSections|Gallery|SizeGuide/.test(file)) {
        for (const m of text.matchAll(/\bt\(\s*"([\w.-]+)"/g)) if (!keys.has(`pdp.${m[1]}`)) missing.push(`${file}: pdp.${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("have every sort and facet the page builds a key for", () => {
    const wanted = [
      ...["featured", "price-asc", "price-desc", "name"].map((k) => `listing.sort.${k}`),
      ...["price", "weave", "fabric", "colour", "occasion", "size", "state", "region", "craft", "artisan"].map((k) => `listing.facet.${k}`),
      ...["name", "name-desc", "state", "pieces"].map((k) => `directory.sort.${k}`),
      ...["bust", "waist", "shoulder", "length"].map((k) => `pdp.size.${k}`),
      ...["design", "neckline", "sleeves", "lining"].map((k) => `pdp.stitching.${k}`),
    ];
    expect(wanted.filter((k) => !keys.has(k))).toEqual([]);
  });
});
