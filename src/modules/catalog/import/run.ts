// Runs a checked plan: pictures first, then the rows, one weaver or product at
// a time so one failure never blocks the others. A dry run does the same
// database work inside a single transaction that is rolled back at the end.

import type { Prisma } from "@/generated/prisma/client";
import { UserError } from "./errors";
import type { ImageSource } from "./images";
import type { Plan } from "./plan";
import type { CatalogStorage } from "./storage";
import {
  ConflictError,
  productKey,
  skuConflict,
  weaverKey,
  writeProduct,
  writeWeaver,
  type Action,
  type RunContext,
  type Tally,
} from "./write";

type Tx = Prisma.TransactionClient;

export interface ImportDeps {
  /** Runs the work in one database transaction. The work may be retried by nobody: no network calls inside. */
  runTx<T>(work: (tx: Tx) => Promise<T>, timeoutMs?: number): Promise<T>;
  storage: CatalogStorage;
  images: ImageSource;
  now: () => Date;
}

export type Summary = {
  weavers: Tally;
  products: Tally;
  variants: Tally;
  picturesUploaded: number;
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
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    return `database error (${error.name}${typeof code === "string" ? ` ${code}` : ""})`;
  }
  return "unknown error";
}

export async function runImport(
  plan: Plan,
  deps: ImportDeps,
  options: { dryRun: boolean },
): Promise<Summary> {
  if (!options.dryRun) {
    return apply(plan, deps, { dryRun: false, withTx: (work) => deps.runTx(work) });
  }
  try {
    await deps.runTx(async (tx) => {
      const summary = await apply(plan, deps, { dryRun: true, withTx: (work) => work(tx) });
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
  deps: ImportDeps,
  mode: { dryRun: boolean; withTx: <T>(work: (tx: Tx) => Promise<T>) => Promise<T> },
): Promise<Summary> {
  const summary: Summary = {
    weavers: emptyTally(),
    products: emptyTally(),
    variants: emptyTally(),
    picturesUploaded: 0,
    failures: [],
  };
  const failedWeavers = new Set<string>();

  /** Uploads one folder of pictures. Returns what to delete if the rows then fail to save. */
  const upload = async (folder: string, files: { key: string; file: string }[]) => {
    const before = new Set(await deps.storage.list(folder));
    const added: string[] = [];
    try {
      for (const { key, file } of files) {
        const { bytes, contentType } = await deps.images.read(file);
        await deps.storage.upload(key, bytes, contentType);
        if (!before.has(key)) added.push(key);
        summary.picturesUploaded += 1;
      }
    } catch (error) {
      await deps.storage.remove(added).catch(() => undefined);
      throw error;
    }
    return added;
  };

  for (const weaver of plan.weavers) {
    let added: string[] = [];
    try {
      if (!mode.dryRun) {
        added = await upload(
          `weavers/${weaver.code}`,
          weaver.portfolio.map(({ file }) => ({ key: weaverKey(weaver.code, file), file })),
        );
      }
      bump(summary.weavers, await mode.withTx((tx) => writeWeaver(tx, weaver)));
    } catch (error) {
      await deps.storage.remove(added).catch(() => undefined);
      failedWeavers.add(weaver.code);
      summary.failures.push({ key: weaver.code, reason: reasonOf(error) });
    }
  }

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

  for (const [index, product] of plan.products.entries()) {
    if (failedWeavers.has(product.weaverCode)) {
      summary.failures.push({ key: product.code, reason: `weaver ${product.weaverCode} could not be saved` });
      continue;
    }
    const context: RunContext = {
      now: deps.now(),
      categoryOrder,
      collectionOrder,
      productOrder: index,
    };

    let added: string[] = [];
    try {
      // Refuse a SKU conflict before any picture is uploaded.
      const conflict = await mode.withTx((tx) => skuConflict(tx, product));
      if (conflict) throw new ConflictError(conflict);

      if (!mode.dryRun) {
        added = await upload(
          `products/${product.code}`,
          product.images.map(({ file }) => ({ key: productKey(product.code, file), file })),
        );
      }
      const result = await mode.withTx((tx) => writeProduct(tx, product, context));
      bump(summary.products, result.action);
      summary.variants.created += result.variants.created;
      summary.variants.updated += result.variants.updated;
      summary.variants.unchanged += result.variants.unchanged;
    } catch (error) {
      // Rows did not save, so pictures added by this run would be orphans.
      await deps.storage.remove(added).catch(() => undefined);
      summary.failures.push({ key: product.code, reason: reasonOf(error) });
    }
  }

  return summary;
}
