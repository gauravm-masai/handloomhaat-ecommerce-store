// One call that reads every batch and checks everything before any write.

import path from "node:path";
import { checkAssets, type AssetReport } from "./assets";
import { crossChecks } from "./checks";
import { buildPlan, type Plan, type Rejection } from "./plan";
import { loadSource, type Source } from "./source";

export type Validated = {
  source: Source;
  /** What passed every check. */
  plan: Plan;
  assets: AssetReport;
  warnings: string[];
  /** Files that are missing or unreadable. When this is not empty, nothing should be loaded. */
  fatal: string[];
};

export async function validateCatalogue(root: string): Promise<Validated> {
  const source = await loadSource(path.resolve(root));
  const fatal = source.problems.map((p) => `${p.where}: ${p.reason}`);

  const planned = buildPlan(source.products, source.weavers);
  const extra = crossChecks(planned, source);
  const rejectedNow = new Set(extra.rejections.map((r) => r.key));
  const afterCross: Plan = {
    ...planned,
    products: planned.products.filter((p) => !rejectedNow.has(p.code)),
    rejections: [...planned.rejections, ...extra.rejections],
    rejectedProducts: [...planned.rejectedProducts, ...[...rejectedNow].filter((k) => !planned.rejectedProducts.includes(k))],
  };

  const assets = await checkAssets(afterCross, source);
  return { source, plan: assets.plan, assets, warnings: [...extra.warnings, ...assets.warnings], fatal };
}

/** Rejections with the batch folder named, in the order they were found. */
export function describeRejection(r: Rejection, source: Source): string {
  if (r.file === "products.csv" && r.row !== null && r.row >= 1_000_000) {
    const batch = Math.floor(r.row / 1_000_000);
    return `batch-${batch}/products.csv row ${r.row % 1_000_000} [${r.key}]: ${r.reason}`;
  }
  if (r.file === "weavers.csv") {
    const at = r.row !== null && r.row >= 1_000_000 ? `batch-${Math.floor(r.row / 1_000_000)} weaver list row ${r.row % 1_000_000}` : "weaver list";
    return `${at} [${r.key}]: ${r.reason}`;
  }
  return `${r.file}${r.row === null ? "" : ` row ${r.row}`} [${r.key}]: ${r.reason}`;
}
