// The one-minute timer on a developer's machine: moves every order, return and
// loyalty item that is due. In production Supabase Cron calls /api/timer instead.
// Run: npm run timer   (add -- --once for a single run). Development only.
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");

if (process.env.APP_ENV !== "development") {
  console.error("Refused: set APP_ENV=development in your own .env to run the local timer.");
  process.exit(1);
}
const { advanceDueWork } = await import("../src/modules/fulfilment/service");
const { getDb } = await import("../src/lib/db");

const once = process.argv.includes("--once");
async function run() {
  try {
    const { orders, steps, failed } = await advanceDueWork();
    if (once || steps || failed) console.log(`${new Date().toISOString()} orders due ${orders}, steps ${steps}, failed ${failed}`);
    if (failed) process.exitCode = 1;
  } catch (error) {
    // The error name only: messages can contain the host or user name.
    console.error(`timer run failed (${error instanceof Error ? error.name : "unknown"})`);
    process.exitCode = 1;
  }
}

await run();
if (once) await getDb().$disconnect();
else {
  console.log("Timer running every minute. Press Ctrl+C to stop.");
  // The next run is booked only after this one ends, so two never overlap.
  const next = () => setTimeout(() => void run().then(next), 60_000);
  next();
}
