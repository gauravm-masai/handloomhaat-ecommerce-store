import type { Plan } from "./plan";
import type { Summary } from "./run";

const tally = (t: { created: number; updated: number; unchanged: number }) =>
  `${t.created} created, ${t.updated} updated, ${t.unchanged} unchanged`;

/** Plain-text report for the terminal. Contains no secrets and no database details. */
export function formatReport(plan: Plan, summary: Summary | null, dryRun: boolean): string[] {
  const lines: string[] = [];

  if (plan.rejections.length) {
    lines.push("Rejected rows (these are not loaded):");
    for (const r of plan.rejections) {
      const where = r.row === null ? r.file : `${r.file} row ${r.row}`;
      lines.push(`  - ${where} [${r.key}]: ${r.reason}`);
    }
    lines.push("");
  }
  if (summary?.failures.length) {
    lines.push("Passed the checks but could not be saved:");
    for (const f of summary.failures) lines.push(`  - [${f.key}]: ${f.reason}`);
    lines.push("");
  }

  const rejectedProducts = plan.rejectedProducts.length;
  lines.push(dryRun ? "Dry run: nothing was written. This is what a real run would do." : "Import finished.");
  if (summary) {
    lines.push(`  Weavers:  ${tally(summary.weavers)}`);
    lines.push(`  Products: ${tally(summary.products)}, ${rejectedProducts} rejected`);
    lines.push(`  Variants: ${tally(summary.variants)}`);
    if (!dryRun) lines.push(`  Pictures uploaded: ${summary.picturesUploaded}`);
  } else {
    lines.push(`  Products ready: ${plan.products.length}, ${rejectedProducts} rejected`);
  }
  return lines;
}
