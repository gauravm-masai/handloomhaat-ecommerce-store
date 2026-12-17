// The storefront shows no words of its own: every label, heading and message
// comes from the database. This fails if a component adds a literal.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const roots = [
  "src/components/home",
  "src/components/layout",
  "src/components/ui",
  "src/components/shop",
  "src/components/product",
  "src/components/weaver",
  "src/app/(store)/weavers",
  "src/app/(store)/page.tsx",
  "src/app/(store)/products",
  "src/components/auth",
  "src/components/account",
  "src/app/(store)/login",
  "src/app/(store)/account",
  "src/app/(store)/forgot-password",
  "src/app/(store)/reset-password",
  "src/components/orders",
  "src/app/(store)/orders",
  "src/app/(store)/help",
  "src/app/(store)/returns",
  "src/components/support",
  "src/components/help",
  "src/app/(store)/terms",
  "src/app/(store)/membership",
  "src/app/(store)/offers",
  "src/app/(store)/reviews",
  "src/components/membership",
  "src/components/reviews",
  "src/components/rewards",
  "src/components/editorial",
  "src/app/(store)/stories",
  "src/app/(store)/weaves",
  "src/app/(store)/regions",
  "src/app/(store)/lookbook",
  "src/components/tryon",
  "src/app/(store)/try-on",
  "src/components/wishlist",
  "src/app/(store)/stylist",
  "src/components/stylist",
  "src/app/(store)/wishlist",
  "src/components/recent",
  "src/app/(store)/recently-viewed",
];

function files(path: string): string[] {
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).flatMap((n) => files(join(path, n)));
}

// Text between tags, and attributes that are read aloud or shown.
const TEXT_NODE = />\s*([^<>{}\n]*[A-Za-z]{2,}[^<>{}\n]*)\s*</g;
const ATTRIBUTE = /\b(?:aria-label|alt|title|placeholder)="([^"{]*[A-Za-z]{2,}[^"]*)"/g;

// Fixed accessibility mechanics owned by code, not content.
const ALLOWED = new Set<string>();
// Components in ui/ that are demonstrations of the design system, not storefront copy.
const SKIP = [/Field\.tsx$/, /SkipLink\.tsx$/, /Logo\.tsx$/];

describe("storefront components hold no literal copy", () => {
  const found = roots
    .flatMap(files)
    .filter((f) => f.endsWith(".tsx") && !SKIP.some((s) => s.test(f)))
    .flatMap((f) => {
      const text = readFileSync(f, "utf8");
      return [...text.matchAll(TEXT_NODE), ...text.matchAll(ATTRIBUTE)]
        .map((m) => `${f}: ${m[1].trim()}`)
        // Code that merely sits between a ">" and a "<" is not text.
        .filter((line) => !/[()[\]=;?]|: Promise/.test(line))
        .filter((line) => !ALLOWED.has(line));
    });
  it("finds none", () => {
    expect(found).toEqual([]);
  });
});
