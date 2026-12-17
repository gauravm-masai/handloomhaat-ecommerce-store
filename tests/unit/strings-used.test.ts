// A page that asks for a string the database does not have shows a blank.
// This reads the listing and product pages and checks every key they use is
// in the starting content, so a typo is caught here and not by a shopper.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const roots = ["src/app/(store)/account/orders", "src/components/orders", "src/app/(store)/help", "src/app/(store)/account/returns", "src/components/support", "src/components/help", "src/app/(store)/terms", "src/app/(store)/products", "src/components/shop", "src/components/product", "src/app/(store)/weavers", "src/components/weaver", "src/app/(store)/membership", "src/app/(store)/offers", "src/app/(store)/reviews", "src/components/membership", "src/components/reviews", "src/components/rewards", "src/components/editorial", "src/app/(store)/stories", "src/app/(store)/weaves", "src/app/(store)/regions", "src/app/(store)/lookbook", "src/app/(store)/privacy", "src/app/(store)/try-on", "src/components/tryon", "src/app/(store)/account/wishlist", "src/components/wishlist", "src/app/(store)/stylist", "src/components/stylist", "src/app/(store)/products/[slug]/customise", "src/components/studio"];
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
      if (/components[\\/]studio/.test(file)) {
        for (const m of text.matchAll(/\bt\(\s*"([\w.-]+)"/g)) if (!keys.has(`studio.${m[1]}`)) missing.push(`${file}: studio.${m[1]}`);
        for (const m of text.matchAll(/\btm\(\s*[`"]m\.([\w.]+)/g)) if (!keys.has(`checkout.m.${m[1]}`) && !m[1].includes("$")) missing.push(`${file}: checkout.m.${m[1]}`);
      }
      if (/TryOnStudio/.test(file)) {
        for (const m of text.matchAll(/\bt\(\s*"([\w.-]+)"/g)) if (!keys.has(`tryon.${m[1]}`)) missing.push(`${file}: tryon.${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("have every stylist key the browser asks for", () => {
    const wanted = [
      ...[...readFileSync("src/components/stylist/StylistStudio.tsx", "utf8").matchAll(/\bt\(\s*"([\w.-]+)"/g)].map((m) => m[1]),
      ...["1", "2", "3", "more", "cheaper", "look"].map((k) => `prompt.${k}`),
      ...["inspiration", "wardrobe"].flatMap((k) => [`photo.${k}`, `photo.${k}.hint`]),
      ...["occasion", "fabric", "weave", "colour"].map((k) => `mismatch.${k}`),
      ...["consent", "photo", "unavailable", "invalid", "signin", "expired"].map((k) => `error.${k}`),
    ];
    expect(wanted.filter((k) => !keys.has(`stylist.${k}`))).toEqual([]);
  });

  it("have every wishlist key the browser asks for", () => {
    const missing = files("src/components/wishlist").flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/\bt\(\s*"([\w.-]+)"/g)].filter((m) => !keys.has(`wishlist.${m[1]}`)).map((m) => `${file}: ${m[1]}`),
    );
    expect(missing).toEqual([]);
  });

  it("have every recently viewed key the browser asks for", () => {
    const missing = files("src/components/recent").flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/\bt\(\s*"([\w.-]+)"/g)].filter((m) => !keys.has(`recent.${m[1]}`)).map((m) => `${file}: ${m[1]}`),
    );
    expect(missing).toEqual([]);
  });

  it("have every sort and facet the page builds a key for", () => {
    const wanted = [
      ...["featured", "price-asc", "price-desc", "name"].map((k) => `listing.sort.${k}`),
      ...["price", "weave", "fabric", "colour", "occasion", "size", "state", "region", "craft", "artisan"].map((k) => `listing.facet.${k}`),
      ...["name", "name-desc", "state", "pieces"].map((k) => `directory.sort.${k}`),
      ...["bust", "waist", "shoulder", "length"].map((k) => `pdp.size.${k}`),
      ...["design", "neckline", "sleeves", "lining"].map((k) => `pdp.stitching.${k}`),
      ...["design", "neckline", "sleeves", "lining"].map((k) => `tryon.stitching.${k}`),
      ...["photo", "consent", "limit", "unavailable", "ineligible", "invalid", "duplicate"].map((k) => `tryon.error.${k}`),
    ];
    expect(wanted.filter((k) => !keys.has(k))).toEqual([]);
  });
});
