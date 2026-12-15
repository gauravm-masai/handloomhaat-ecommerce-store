// Owner-only catalogue import (PRD-03 J09). Run from the project root:
//   npm run import:catalog -- --dry-run
//   npm run import:catalog
// Reads products.csv, weavers.csv and the images folder from data/catalog,
// checks every row, then loads what passed. Safe to run again.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { getDb } from "../src/lib/db";
import { UserError } from "../src/modules/catalog/import/errors";
import { PRODUCT_COLUMNS, WEAVER_COLUMNS } from "../src/modules/catalog/import/columns";
import { readCsv } from "../src/modules/catalog/import/csv";
import { checkImages, createFolderImages } from "../src/modules/catalog/import/images";
import { buildPlan } from "../src/modules/catalog/import/plan";
import { formatReport } from "../src/modules/catalog/import/report";
import { runImport } from "../src/modules/catalog/import/run";
import { createSupabaseStorage, type CatalogStorage } from "../src/modules/catalog/import/storage";

if (existsSync(".env")) process.loadEnvFile(".env");

const { values } = parseArgs({
  options: {
    dir: { type: "string", default: "data/catalog" },
    "dry-run": { type: "boolean", default: false },
    only: { type: "string" },
  },
});
const dryRun = values["dry-run"] ?? false;
const folder = path.resolve(values.dir ?? "data/catalog");

// A dry run never touches storage.
const noStorage: CatalogStorage = {
  list: () => Promise.reject(new UserError("storage is not used in a dry run")),
  upload: () => Promise.reject(new UserError("storage is not used in a dry run")),
  remove: () => Promise.reject(new UserError("storage is not used in a dry run")),
};

function read(name: string): string {
  const file = path.join(folder, name);
  if (!existsSync(file)) throw new UserError(`${name} not found in ${folder}`);
  return readFileSync(file, "utf8");
}

async function main() {
  const products = readCsv(read("products.csv"), PRODUCT_COLUMNS);
  const weavers = readCsv(read("weavers.csv"), WEAVER_COLUMNS);
  const fatal = [
    products.fatal ? `products.csv: ${products.fatal}` : null,
    weavers.fatal ? `weavers.csv: ${weavers.fatal}` : null,
  ].filter(Boolean);
  if (fatal.length) {
    console.error(`Nothing was loaded.\n  - ${fatal.join("\n  - ")}`);
    process.exitCode = 1;
    return;
  }

  const images = createFolderImages(path.join(folder, "images"));
  let plan = await checkImages(buildPlan(products, weavers), images);
  if (values.only) {
    plan = { ...plan, products: plan.products.filter((product) => product.code === values.only) };
  }

  const db = getDb();
  try {
    const summary = await runImport(
      plan,
      {
        runTx: (work, timeoutMs) =>
          db.$transaction(work, { maxWait: 15_000, timeout: timeoutMs ?? 30_000 }),
        storage: dryRun ? noStorage : createSupabaseStorage(),
        images,
        now: () => new Date(),
      },
      { dryRun },
    );

    if (!dryRun) {
      await db.auditLog.create({
        data: {
          actorKind: "SYSTEM",
          action: "catalog.import",
          target: "catalog",
          changes: {
            weavers: summary.weavers,
            products: summary.products,
            variants: summary.variants,
            rejectedProducts: plan.rejectedProducts.length,
          },
        },
      });
    }

    console.log(formatReport(plan, summary, dryRun).join("\n"));
    if (plan.rejections.length || summary.failures.length) process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Our own messages are safe to print. For anything else only the error name,
  // because messages can contain the host or user name.
  const reason =
    error instanceof UserError ? error.message : error instanceof Error ? error.name : "unknown error";
  console.error(`Import stopped: ${reason}`);
  process.exitCode = 1;
});
