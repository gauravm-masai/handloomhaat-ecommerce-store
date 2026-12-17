// Writes a short AI weave story for every weave and state on a published product that
// has none yet. Run from the project root:
//   npm run weave-stories
// Safe to run again: it only adds what is missing and never changes a saved story.
// Needs GEMINI_API_KEY. Each story is asked for with store: false.

import { existsSync } from "node:fs";
import { getDb } from "../src/lib/db";
import { makeWeaveStory, weavesInUse } from "../src/modules/weave-story/service";

if (existsSync(".env")) process.loadEnvFile(".env");

try {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
  const counts = { saved: 0, exists: 0, failed: 0 };
  for (const { weave, state } of await weavesInUse()) {
    const result = await makeWeaveStory(weave, state);
    counts[result] += 1;
    console.log(`${result.padEnd(7)} ${weave} (${state})`);
  }
  console.log(`Saved ${counts.saved}, already there ${counts.exists}, failed ${counts.failed}.`);
  if (counts.failed > 0) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await getDb().$disconnect();
}
