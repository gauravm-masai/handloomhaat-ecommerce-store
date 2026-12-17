// Loads the brand headlines and hooks for the homepage hero. Run from the project root:
//   npm run seed:taglines            loads data/content/hero-taglines.json
//   npm run seed:taglines -- --ai    also asks Gemini for new lines (needs GEMINI_API_KEY)
// Safe to run again: a headline that is already stored is skipped, nothing is overwritten.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getDb } from "../src/lib/db";
import { generate } from "../src/modules/ai/gemini";

if (existsSync(".env")) process.loadEnvFile(".env");

const lines = z.array(z.object({ headline: z.string().min(8).max(60), body: z.string().min(15).max(110) })).min(1);
const SYSTEM = `You write homepage hero copy for HandloomHaat, an online store for handloom sarees and ethnic wear made by weavers across India. Buyers care about the weave, the region and the maker.
Write 20 brand lines. Each has a headline (3 to 8 words) and a one-sentence hook (under 16 words). They build the HandloomHaat brand: craft, heritage, makers, India. Never describe one specific product, never claim certifications, never name real people or real organisations. Warm, confident, plain English. Example: headline "Woven by hand, rooted in place." hook "Discover Indian textiles by weave, region and maker."
Answer with a JSON array only: [{"headline": "...", "body": "..."}].`;

try {
  const db = getDb();
  const fromFile = lines.parse(JSON.parse(readFileSync(path.resolve("data/content/hero-taglines.json"), "utf8"))).map((l) => ({ ...l, source: "MANUAL" }));
  let ai: { headline: string; body: string; source: string }[] = [];
  if (process.argv.includes("--ai")) {
    const raw = await generate({ system: SYSTEM, turns: [{ role: "user", text: "Write the 20 lines now." }] });
    const json = raw.slice(raw.indexOf("["), raw.lastIndexOf("]") + 1);
    ai = lines.parse(JSON.parse(json)).map((l) => ({ ...l, source: "AI" }));
  }
  const { count } = await db.heroTagline.createMany({ data: [...fromFile, ...ai], skipDuplicates: true });
  console.log(`Added ${count} hero lines (${fromFile.length} from file, ${ai.length} from AI). Total now ${await db.heroTagline.count()}.`);
  await db.$disconnect();
} catch (error) {
  console.error(error instanceof Error ? error.message : "seed failed");
  process.exitCode = 1;
}
