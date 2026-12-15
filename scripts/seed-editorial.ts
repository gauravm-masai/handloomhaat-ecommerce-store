// Loads the starting stories and looks from data/content/editorial.json. Run from the project root:
//   npm run seed:editorial
// Run `npm run seed:content` first (it loads the words) and the catalogue import before this.
// Safe to run again: it only adds what is missing and never overwrites edits.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { getDb } from "../src/lib/db";
import { editorialFile, seedEditorial } from "../src/modules/editorial/seed";

if (existsSync(".env")) process.loadEnvFile(".env");

try {
  const parsed = editorialFile.safeParse(JSON.parse(readFileSync(path.resolve("data/content/editorial.json"), "utf8")));
  if (!parsed.success) throw new Error(`editorial.json is not valid (${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")})`);
  const db = getDb();
  const { added, warnings } = await seedEditorial(db, parsed.data);
  console.log("Added:", Object.entries(added).map(([k, v]) => `${k} ${v}`).join(", "));
  for (const w of warnings) console.warn(`Warning: ${w}`);
  await db.$disconnect();
} catch (error) {
  console.error(error instanceof Error ? error.message : "seed failed");
  process.exitCode = 1;
}
