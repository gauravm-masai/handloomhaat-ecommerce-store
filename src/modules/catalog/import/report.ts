import { describeRejection, type Validated } from "./validate";
import type { Summary } from "./run";

const tally = (t: { created: number; updated: number; unchanged: number }) =>
  `${t.created} created, ${t.updated} updated, ${t.unchanged} unchanged`;

export const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

/** What the files contain and whether they pass. Contains no secrets. */
export function formatValidation(v: Validated): string[] {
  const lines: string[] = [];
  const { plan, assets, source } = v;

  lines.push(`Batches: ${source.batches.map((b) => b.name).join(", ") || "none"}`);
  lines.push(`Weaver lists first found in: ${source.masterBatch?.name ?? "none"}`);
  for (const message of v.fatal) lines.push(`  PROBLEM ${message}`);

  if (plan.rejections.length) {
    lines.push("", "Rejected (these are not loaded):");
    for (const r of plan.rejections) lines.push(`  - ${describeRejection(r, source)}`);
  }
  if (v.warnings.length) {
    lines.push("", "Warnings (these do not stop a load):");
    for (const w of v.warnings) lines.push(`  - ${w}`);
  }

  const stats = assets.stats;
  const variants = plan.products.reduce((n, p) => n + p.variants.length, 0);
  lines.push(
    "",
    "Ready to load:",
    `  Products:               ${plan.products.length}  (${plan.rejectedProducts.length} rejected)`,
    `  SKUs (variants):        ${variants}`,
    `  Weavers:                ${plan.weavers.length}  (${plan.rejectedWeavers.length} rejected)`,
    `  Weaver portfolio:       ${stats.portfolioImages} photos`,
    `  Product pictures:       ${stats.productImages}`,
    `  Product image sizes:    ${stats.variations} (${stats.webpVariations} WebP, ${stats.tryOnVariations} try-on JPEG)`,
    `  Derivatives to store:   ${mb(stats.bytesDerivatives)} (public bucket)`,
    `  Originals to store:     ${mb(stats.bytesMasters)} (private bucket)`,
  );
  return lines;
}

export function formatSummary(summary: Summary, dryRun: boolean): string[] {
  const lines = [dryRun ? "Dry run: nothing was written." : "Import finished."];
  lines.push(`  Weavers:  ${tally(summary.weavers)}`);
  lines.push(`  Products: ${tally(summary.products)}`);
  lines.push(`  Variants: ${tally(summary.variants)}`);
  if (!dryRun) {
    lines.push(
      `  Files:    ${summary.filesUploaded} uploaded (${mb(summary.bytesUploaded)}), ${summary.filesReused} already stored`,
    );
  }
  if (summary.failures.length) {
    lines.push("", "Passed the checks but could not be saved:");
    for (const f of summary.failures) lines.push(`  - [${f.key}]: ${f.reason}`);
  }
  return lines;
}
