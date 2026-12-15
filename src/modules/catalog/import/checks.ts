// Checks that look across products and batches rather than at one row.
// Problems reject the products involved; the rest are warnings.

import type { Plan, Rejection } from "./plan";
import { slugify } from "./slug";
import type { Source } from "./source";

export type CrossChecks = { rejections: Rejection[]; warnings: string[] };

export function crossChecks(plan: Plan, source: Source): CrossChecks {
  const rejections: Rejection[] = [];
  const warnings: string[] = [];
  const reject = (key: string, reason: string) =>
    rejections.push({ file: "products.csv", row: null, key, reason });

  // The same product in two batches, whether the data agrees or not.
  for (const [code, batches] of source.productBatch) {
    if (batches.size > 1) reject(code, `product_code appears in ${[...batches].join(" and ")}; each product belongs to one batch`);
  }

  // Two different category paths must not share a slug.
  const slugs = new Map<string, string>();
  for (const product of plan.products) {
    product.categoryPath.forEach((_, depth) => {
      const names = product.categoryPath.slice(0, depth + 1);
      const slug = names.map(slugify).join("-");
      const path = names.join(" > ");
      const known = slugs.get(slug);
      if (known && known !== path) reject(product.code, `category "${path}" has the same page address as "${known}"`);
      slugs.set(slug, path);
    });
  }

  // Collections: a name is used consistently (case differences become two collections).
  const collectionSlugs = new Map<string, string>();
  for (const product of plan.products) {
    for (const name of product.collections) {
      const slug = slugify(name);
      const known = collectionSlugs.get(slug);
      if (known && known !== name) reject(product.code, `collection "${name}" and "${known}" have the same page address`);
      collectionSlugs.set(slug, name);
    }
  }

  for (const product of plan.products) {
    // A product with several sizes needs measurements on every size.
    const sizes = product.variants.filter((v) => v.size !== "");
    if (sizes.length > 1 && sizes.some((v) => v.measurements === null)) {
      warnings.push(`${product.code}: some sizes have no measurements, so the size guide will be incomplete`);
    }
    // A saree has one colour per SKU: custom colour is only meaningful with a base colour.
    if (product.customColourAllowed && product.variants.every((v) => v.colour === "")) {
      warnings.push(`${product.code}: custom colour is allowed but the product has no base colour`);
    }
  }

  // Product names that give the same page address.
  const names = new Map<string, string>();
  for (const product of plan.products) {
    const slug = slugify(product.name);
    const known = names.get(slug);
    if (known) warnings.push(`${product.code} and ${known} have the same name; the second gets its code in its address`);
    else names.set(slug, product.code);
  }

  // Weavers nobody uses.
  const used = new Set(plan.products.map((p) => p.weaverCode));
  const idle = plan.weavers.filter((w) => !used.has(w.code)).map((w) => w.code);
  if (idle.length) warnings.push(`weavers with no products: ${idle.join(", ")}`);

  return { rejections, warnings };
}
