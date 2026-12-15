// Loads the starting homepage content from data/content. Run from the project root:
//   npm run seed:content
// Safe to run again: it only adds what is missing and never overwrites edits.
// Run `npm run import:heroes` first so the fallback hero has its picture.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { getDb } from "../src/lib/db";
import { seedContent, seedFiles, type SeedInput } from "../src/modules/content/seed";

if (existsSync(".env")) process.loadEnvFile(".env");

function load<K extends keyof typeof seedFiles>(name: K): SeedInput[K] {
  const file = path.resolve("data/content", `${name}.json`);
  const parsed = seedFiles[name].safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    const where = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`${name}.json is not valid (${where})`);
  }
  return parsed.data as SeedInput[K];
}

try {
  const db = getDb();
  const { added, warnings } = await seedContent(db, {
    strings: load("strings"),
    settings: load("settings"),
    nav: load("nav"),
    terms: load("terms"),
    map: load("map"),
    home: load("home"),
  });
  console.log("Added:", Object.entries(added).map(([k, v]) => `${k} ${v}`).join(", "));
  for (const w of warnings) console.warn(`Warning: ${w}`);
  await db.$disconnect();
} catch (error) {
  console.error(error instanceof Error ? error.message : "seed failed");
  process.exitCode = 1;
}
