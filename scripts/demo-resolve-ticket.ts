// Demo helper until the Human Support pages exist: marks one ticket Resolved so the
// shopper can rate it and reopen it. Run: npm run demo:resolve-ticket -- T-000012
// Refuses to run unless APP_ENV=development, so it can never touch production.
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");

const { getDb } = await import("../src/lib/db");

if (process.env.APP_ENV !== "development") {
  console.error("Refused: set APP_ENV=development in your own .env to use this demo helper.");
  process.exit(1);
}
const code = /^T-(\d{1,9})$/.exec(process.argv[2] ?? "");
if (!code) {
  console.error("Usage: npm run demo:resolve-ticket -- T-000012");
  process.exit(1);
}
const db = getDb();
const ticket = await db.ticket.findUnique({ where: { ticketNumber: Number(code[1]) }, select: { id: true, status: true } });
if (!ticket) {
  console.error("No such ticket.");
  process.exit(1);
}
await db.$transaction(async (tx) => {
  const last = await tx.ticketMessage.aggregate({ where: { ticketId: ticket.id }, _max: { sequence: true } });
  await tx.ticket.update({ where: { id: ticket.id }, data: { status: "RESOLVED", resolvedAt: new Date(), resolutionSummary: "Demo resolution" } });
  await tx.ticketMessage.create({ data: { ticketId: ticket.id, sequence: (last._max.sequence ?? 0) + 1, kind: "STATUS_CHANGE", authorKind: "SYSTEM", body: "Resolved · We reviewed your enquiry and shared the available information." } });
});
console.log(`${process.argv[2]} is now Resolved.`);
await db.$disconnect();
