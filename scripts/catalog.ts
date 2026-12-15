// Owner-only catalogue commands. Run from the project root:
//   npm run catalog:audit        check the files only (no database, no storage)
//   npm run catalog:dry-run      audit, plus a read-only look at the database and storage
//   npm run catalog:reset        development only: empty the catalogue (asks for confirmation)
//   npm run catalog:import       load or update products; never resets
//   npm run catalog:verify       compare the database and storage with the files
//   npm run catalog:cleanup      remove old catalogue files from storage (asks for confirmation)

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { getDb } from "../src/lib/db";
import { classify, listCatalogueObjects, totalBytes } from "../src/modules/catalog/cleanup";
import { buildDryRunReport, isMigrated } from "../src/modules/catalog/dry-run";
import { checkExpectations } from "../src/modules/catalog/import/expect";
import { UserError } from "../src/modules/catalog/import/errors";
import { formatSummary, formatValidation, mb } from "../src/modules/catalog/import/report";
import { runImport } from "../src/modules/catalog/import/run";
import { validateCatalogue } from "../src/modules/catalog/import/validate";
import { assertDevelopment } from "../src/modules/catalog/reset/guard";
import { relink } from "../src/modules/catalog/reset/relink";
import { assess, executeReset, saveSnapshot, takeSnapshot, type Snapshot } from "../src/modules/catalog/reset/run";
import { verifyCatalogue } from "../src/modules/catalog/verify";
import { createSupabaseStorage } from "../src/modules/media/storage";

if (existsSync(".env")) process.loadEnvFile(".env");

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    dir: { type: "string", default: "data/catalog" },
    confirm: { type: "string" },
    only: { type: "string" },
    snapshot: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    "size-limit-mb": { type: "string" },
    "expect-products": { type: "string" },
    "expect-skus": { type: "string" },
    "expect-weavers": { type: "string" },
    "expect-portfolio": { type: "string" },
    "expect-images": { type: "string" },
    "expect-variations": { type: "string" },
    "expect-tryon": { type: "string" },
  },
});

const command = positionals[0];

function importDeps(db: ReturnType<typeof getDb>, dryRun: boolean, storage = dryRun ? null : createSupabaseStorage()) {
  return {
    runTx: <T,>(work: (tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]) => Promise<T>, timeoutMs?: number) =>
      db.$transaction(work, { maxWait: 15_000, timeout: timeoutMs ?? 30_000 }),
    // A dry run never touches storage.
    storage: storage ?? (undefined as never),
    now: () => new Date(),
    progress: (done: number, total: number, key: string) => {
      if (done % 10 === 0 || done === total) console.log(`  ${done}/${total} ${key}`);
    },
  };
}

async function main() {
  const dir = values.dir ?? "data/catalog";
  switch (command) {
    case "audit": {
      const result = await validateCatalogue(dir);
      console.log(formatValidation(result).join("\n"));
      const misses = checkExpectations(result, values);
      for (const miss of misses) console.log(`  EXPECTED ${miss}`);
      if (result.fatal.length || result.plan.rejections.length || misses.length) process.exitCode = 1;
      else console.log("\nAudit passed: every file and row is valid.");
      return;
    }

    case "dry-run": {
      // Reads files, the database and storage. Writes nothing anywhere except the report file.
      const result = await validateCatalogue(dir);
      const db = getDb();
      try {
        const lines = await buildDryRunReport(db, createSupabaseStorage(), result, {
          sizeLimitMb: values["size-limit-mb"] ? Number(values["size-limit-mb"]) : undefined,
        });
        if (await isMigrated(db)) {
          const summary = await runImport(result.plan, result.assets, importDeps(db, true), { dryRun: true });
          lines.push("", "## Import preview (rolled back)", "", "```", ...formatSummary(summary, true), "```");
        }
        await mkdir("data/reports", { recursive: true });
        const file = path.join("data/reports", "catalogue-rebuild-dry-run.md");
        await writeFile(file, lines.join("\n") + "\n");
        console.log(lines.join("\n"));
        console.log(`\nReport saved to ${file}`);
        if (result.fatal.length || result.plan.rejections.length) process.exitCode = 1;
      } finally {
        await db.$disconnect();
      }
      return;
    }

    case "reset": {
      const db = getDb();
      try {
        const assessment = await assess(db);
        console.log("The reset would empty these tables, in this order:");
        for (const c of assessment.counts) console.log(`  ${c.table}: ${c.rows} rows`);
        for (const n of [...assessment.nulled, ...assessment.detached].filter((x) => x.rows > 0)) console.log(`  link cleared: ${n.table}.${n.column} (${n.rows} rows keep their data)`);
        const guard = assertDevelopment(process.env, values.confirm);
        console.log(`\nDevelopment project confirmed (${guard.masked}).`);
        const snapshot = await takeSnapshot(db, assessment);
        const file = await saveSnapshot(snapshot);
        console.log(`Snapshot written to ${file}`);
        const result = await executeReset(db, assessment);
        console.log(`Reset finished: ${result.deleted.reduce((n, d) => n + d.rows, 0)} rows deleted.`);
        console.log("Next: npm run db:migrate, then npm run catalog:import -- --snapshot <that file>");
      } finally {
        await db.$disconnect();
      }
      return;
    }

    case "import": {
      const dryRun = values["dry-run"] ?? false;
      const result = await validateCatalogue(dir);
      console.log(formatValidation(result).join("\n"));
      if (result.fatal.length) throw new UserError("the catalogue files have problems; nothing was loaded");
      const misses = checkExpectations(result, values);
      for (const miss of misses) console.log(`  EXPECTED ${miss}`);
      if (misses.length) throw new UserError("the totals do not match what you expected; nothing was loaded");
      let plan = result.plan;
      if (values.only) plan = { ...plan, products: plan.products.filter((p) => p.code === values.only) };

      const db = getDb();
      try {
        if (!(await isMigrated(db))) throw new UserError("the database is not migrated yet: run npm run db:migrate first");
        const storage = createSupabaseStorage();
        if (!dryRun) console.log(`Private bucket: ${await storage.ensureMasterBucket()}`);
        const summary = await runImport(plan, result.assets, importDeps(db, dryRun, storage), { dryRun });
        console.log(formatSummary(summary, dryRun).join("\n"));
        if (!dryRun) {
          await db.auditLog.create({
            data: {
              actorKind: "SYSTEM",
              action: "catalog.import",
              target: "catalog",
              changes: { weavers: summary.weavers, products: summary.products, variants: summary.variants, rejected: plan.rejectedProducts.length },
            },
          });
          if (values.snapshot) {
            const snapshot = JSON.parse(await readFile(values.snapshot, "utf8")) as Snapshot;
            const linked = await relink(db, snapshot);
            console.log("\nReconnected after the reset:");
            console.log(`  Banners: ${linked.heroSlides.linked} linked`);
            console.log(`  Weaver logins: ${linked.staff.linked} linked`);
            console.log(`  Offers: ${linked.offers.linked} linked`);
            console.log(`  Rules restored: ${linked.checks.restored.length}`);
            for (const u of [...linked.checks.failed.map((c) => `rule ${c}`), ...linked.heroSlides.unresolved, ...linked.staff.unresolved, ...linked.offers.unresolved]) console.log(`  NOT RECONNECTED ${u}`);
          }
          console.log("\nNext: npm run seed:content (adds filter terms for the new values), then npm run catalog:verify");
        }
        if (plan.rejections.length || summary.failures.length) process.exitCode = 1;
      } finally {
        await db.$disconnect();
      }
      return;
    }

    case "verify": {
      const result = await validateCatalogue(dir);
      const db = getDb();
      try {
        const checks = await verifyCatalogue(db, createSupabaseStorage(), result);
        for (const c of checks) console.log(`  ${c.ok ? "PASS" : "FAIL"}  ${c.name}: ${c.detail}`);
        const failed = checks.filter((c) => !c.ok).length;
        console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
        if (failed) process.exitCode = 1;
      } finally {
        await db.$disconnect();
      }
      return;
    }

    case "cleanup": {
      const result = await validateCatalogue(dir);
      const db = getDb();
      try {
        const storage = createSupabaseStorage();
        const checks = await verifyCatalogue(db, storage, result);
        const failed = checks.filter((c) => !c.ok);
        if (failed.length) {
          for (const c of failed) console.log(`  FAIL  ${c.name}: ${c.detail}`);
          throw new UserError("verification failed, so nothing will be removed");
        }
        const keys = new Set((await db.imageVariation.findMany({ select: { objectKey: true } })).map((v) => v.objectKey));
        const found = classify(await listCatalogueObjects(storage, "public"), keys);
        const remove = [...found.legacy, ...found.orphaned];
        console.log(`Referenced and kept: ${found.referenced.length} files.`);
        console.log(`Old layout: ${found.legacy.length} files. Unreferenced new layout: ${found.orphaned.length} files. Together ${mb(totalBytes(remove))}.`);
        if (values.confirm !== "delete-old-catalogue-files") {
          console.log("Nothing removed. To remove them run again with --confirm delete-old-catalogue-files");
          return;
        }
        await storage.remove("public", remove.map((o) => o.key));
        console.log(`Removed ${remove.length} files. Hero, brand and editorial files and both buckets were left alone.`);
      } finally {
        await db.$disconnect();
      }
      return;
    }

    default:
      throw new UserError(
        `unknown command "${command ?? ""}". Use audit, dry-run, reset, import, verify or cleanup.`,
      );
  }
}

main().catch((error: unknown) => {
  // Our own messages are safe to print. For anything else only the error name,
  // because messages can contain the host or user name.
  const reason =
    error instanceof UserError || (error instanceof Error && error.name === "StorageError")
      ? error.message
      : error instanceof Error
        ? error.name
        : "unknown error";
  console.error(`Stopped: ${reason}`);
  process.exitCode = 1;
});
