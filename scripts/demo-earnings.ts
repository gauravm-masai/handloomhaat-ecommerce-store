// Sample figures for the demo: one made-up entry for each finished job that has none,
// every other one marked paid. The amounts are fixed examples, not worked out from any
// price, and nothing is paid. Safe to run again. Run: npm run demo:earnings
// Refuses to run unless APP_ENV=development, so it can never touch production.
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");

if (process.env.APP_ENV !== "development") {
  console.error("Refused: set APP_ENV=development in your own .env to use this demo helper.");
  process.exit(1);
}
const { getDb } = await import("../src/lib/db");
const { istDate } = await import("../src/modules/auth/rules");

const SAMPLE_PAISE = [45_000n, 60_000n, 75_000n, 90_000n];
const db = getDb();
const jobs = await db.productionJob.findMany({
  where: { state: "READY", orderItem: { earnings: { none: {} } } },
  orderBy: [{ readyAt: "asc" }, { id: "asc" }],
  select: { id: true, weaverId: true, orderItemId: true, readyAt: true },
});
const now = new Date();
const added = await db.earningEntry.createMany({
  data: jobs.map((job, i) => ({
    weaverId: job.weaverId,
    orderItemId: job.orderItemId,
    eventKey: `demo:earning:${job.id}`,
    amountPaise: SAMPLE_PAISE[i % SAMPLE_PAISE.length],
    entryDate: new Date(istDate(job.readyAt ?? now)),
    paidAt: i % 2 === 0 ? now : null,
  })),
  skipDuplicates: true,
});
console.log(`Sample earnings added: ${added.count}. Mark a job ready first if you expected more.`);
await db.$disconnect();
