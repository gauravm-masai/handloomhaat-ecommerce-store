// Runs a checked plan: pictures first, then the rows, one weaver or product at
// a time so one failure never blocks the others. Several products run at once
// (a small, fixed number). A dry run does the database work inside a single
// transaction that is rolled back at the end and uploads nothing.
//
// Safe to stop and start again: pictures live in folders named after their
// checksum, so a re-run skips what is already stored, and every row compares
// before it writes.

import type { Prisma } from "@/generated/prisma/client";
import { storePrepared } from "@/modules/media/image-service";
import type { MediaStorage } from "@/modules/media/storage";
import type { AssetReport } from "./assets";
import { UserError } from "./errors";
import type { Plan } from "./plan";
import { mapLimit } from "./pool";
import {
  ConflictError,
  ensureTaxonomy,
  skuConflict,
  writeProduct,
  writeWeaver,
  type Action,
  type RunContext,
  type Tally,
} from "./write";

type Tx = Prisma.TransactionClient;

export interface ImportDeps {
  /** Runs the work in one database transaction. No network calls inside the work. */
  runTx<T>(work: (tx: Tx) => Promise<T>, timeoutMs?: number): Promise<T>;
  storage: MediaStorage;
  now: () => Date;
  /** Called after each weaver and product, for progress output. */
  progress?: (done: number, total: number, key: string) => void;
}

export type Summary = {
  weavers: Tally;
  products: Tally;
  variants: Tally;
  filesUploaded: number;
  filesReused: number;
  bytesUploaded: number;
  /** Things that passed the file checks but could not be written. */
  failures: { key: string; reason: string }[];
};

const emptyTally = (): Tally => ({ created: 0, updated: 0, unchanged: 0 });
const bump = (tally: Tally, action: Action) => {
  tally[action] += 1;
};

/** Thrown to roll back a dry run. Carries the result out of the transaction. */
class DryRunRollback extends Error {
  constructor(readonly summary: Summary) {
    super("dry run");
  }
}

/** Safe to print: no query text, values or connection details. */
function reasonOf(error: unknown): string {
  if (error instanceof UserError) return error.message;
  if (error instanceof Error && error.name === "StorageError") return error.message;
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    return `database error (${error.name}${typeof code === "string" ? ` ${code}` : ""})`;
  }
  return "unknown error";
}

export const IMPORT_CONCURRENCY = 4;

export async function runImport(
  plan: Plan,
  assets: AssetReport,
  deps: ImportDeps,
  options: { dryRun: boolean },
): Promise<Summary> {
  if (!options.dryRun) {
    return apply(plan, assets, deps, { dryRun: false, withTx: (work) => deps.runTx(work) });
  }
  try {
    await deps.runTx(async (tx) => {
      const summary = await apply(plan, assets, deps, { dryRun: true, withTx: (work) => work(tx) });
      throw new DryRunRollback(summary);
    }, 600_000);
  } catch (error) {
    if (error instanceof DryRunRollback) return error.summary;
    throw error;
  }
  throw new Error("unreachable");
}

async function apply(
  plan: Plan,
  assets: AssetReport,
  deps: ImportDeps,
  mode: { dryRun: boolean; withTx: <T>(work: (tx: Tx) => Promise<T>) => Promise<T> },
): Promise<Summary> {
  const summary: Summary = {
    weavers: emptyTally(),
    products: emptyTally(),
    variants: emptyTally(),
    filesUploaded: 0,
    filesReused: 0,
    bytesUploaded: 0,
    failures: [],
  };
  const total = plan.weavers.length + plan.products.length;
  let done = 0;
  const tick = (key: string) => {
    done += 1;
    deps.progress?.(done, total, key);
  };
  const failedWeavers = new Set<string>();

  // Within a dry run everything shares one transaction, so it runs one at a time.
  const limit = mode.dryRun ? 1 : IMPORT_CONCURRENCY;

  // ───────────── Weavers (before products, which point at them) ─────────────
  await mapLimit(plan.weavers, limit, async (weaver) => {
    try {
      const files = weaver.portfolio.map(({ file }) => assets.portfolio.get(`${weaver.code}|${file}`));
      if (!mode.dryRun) {
        for (const asset of files) {
          if (!asset) continue;
          const stored = await storePrepared(deps.storage, asset.prepared);
          summary.filesUploaded += stored.uploaded;
          summary.filesReused += stored.reused;
          summary.bytesUploaded += stored.bytesUploaded;
        }
      }
      const byFile = new Map(weaver.portfolio.map(({ file }, i) => [file, files[i]]));
      bump(summary.weavers, await mode.withTx((tx) => writeWeaver(tx, weaver, (file) => byFile.get(file))));
    } catch (error) {
      failedWeavers.add(weaver.code);
      summary.failures.push({ key: weaver.code, reason: reasonOf(error) });
    }
    tick(weaver.code);
  });

  // ───────────── Products ─────────────
  const categoryOrder = new Map<string, number>();
  const collectionOrder = new Map<string, number>();
  for (const product of plan.products) {
    product.categoryPath.forEach((_, depth) => {
      const path = product.categoryPath.slice(0, depth + 1).join(" > ");
      if (!categoryOrder.has(path)) categoryOrder.set(path, categoryOrder.size);
    });
    for (const name of product.collections) {
      if (!collectionOrder.has(name)) collectionOrder.set(name, collectionOrder.size);
    }
  }

  // Categories and collections are shared rows, so create them once, in order, before the products run side by side.
  await mode.withTx(async (tx) => {
    await ensureTaxonomy(tx, plan, { categoryOrder, collectionOrder });
  });

  await mapLimit(plan.products, limit, async (product, index) => {
    if (failedWeavers.has(product.weaverCode)) {
      summary.failures.push({ key: product.code, reason: `weaver ${product.weaverCode} could not be saved` });
      return tick(product.code);
    }
    const context: RunContext = { now: deps.now(), categoryOrder, collectionOrder, productOrder: index };
    try {
      const conflict = await mode.withTx((tx) => skuConflict(tx, product));
      if (conflict) throw new ConflictError(conflict);

      const byFile = assets.byProduct.get(product.code) ?? new Map();
      if (!mode.dryRun) {
        for (const asset of byFile.values()) {
          const stored = await storePrepared(deps.storage, asset.prepared);
          summary.filesUploaded += stored.uploaded;
          summary.filesReused += stored.reused;
          summary.bytesUploaded += stored.bytesUploaded;
        }
      }
      const result = await mode.withTx((tx) => writeProduct(tx, product, context, (file) => byFile.get(file)));
      bump(summary.products, result.action);
      summary.variants.created += result.variants.created;
      summary.variants.updated += result.variants.updated;
      summary.variants.unchanged += result.variants.unchanged;
    } catch (error) {
      summary.failures.push({ key: product.code, reason: reasonOf(error) });
    }
    tick(product.code);
  });

  return summary;
}
