// Owner-only import of the hero campaigns from data/heroes. Run from the project root:
//   npm run import:heroes -- --dry-run
//   npm run import:heroes
// Slides that already exist are left alone, so edits made in the app are kept.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { getDb } from "../src/lib/db";
import { readCsv } from "../src/modules/catalog/import/csv";
import { createFolderImages } from "../src/modules/content/import/folder-images";
import { createSupabaseStorage } from "../src/modules/media/storage";
import { UserError } from "../src/modules/catalog/import/errors";
import { HERO_COLUMNS } from "../src/modules/content/import/heroes";
import { importHeroes } from "../src/modules/content/import/run-heroes";

if (existsSync(".env")) process.loadEnvFile(".env");

/** Hero pictures go in the public bucket. */
function heroStorage() {
  const media = createSupabaseStorage();
  return { upload: (key: string, bytes: Buffer, contentType: string) => media.upload("public", key, bytes, contentType) };
}

const { values } = parseArgs({
  options: { dir: { type: "string", default: "data/heroes" }, "dry-run": { type: "boolean", default: false } },
});
const folder = path.resolve(values.dir ?? "data/heroes");
const dryRun = values["dry-run"] ?? false;

try {
  const csvFile = path.join(folder, "hero-campaigns.csv");
  if (!existsSync(csvFile)) throw new UserError(`hero-campaigns.csv not found in ${folder}`);
  const csv = readCsv(readFileSync(csvFile, "utf8"), HERO_COLUMNS);
  if (csv.fatal) throw new UserError(`hero-campaigns.csv: ${csv.fatal}`);

  const templates = JSON.parse(readFileSync(path.resolve("data/content/home.json"), "utf8")).heroTemplates;
  const db = getDb();
  const report = await importHeroes(
    db,
    dryRun ? null : heroStorage(),
    createFolderImages(folder),
    csv.rows,
    templates,
  );
  const bad = [...csv.badRows.map((b) => ({ ...b })), ...report.rejections];
  console.log(`${dryRun ? "Dry run. Would create" : "Created"} ${report.created}, already there ${report.unchanged}, rejected ${bad.length}.`);
  for (const r of bad) console.log(`  row ${r.row} ${r.key}: ${r.reason}`);
  if (bad.length) process.exitCode = 1;
  await db.$disconnect();
} catch (error) {
  console.error(error instanceof UserError ? error.message : "import failed");
  process.exitCode = 1;
}
