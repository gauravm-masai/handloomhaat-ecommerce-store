import "server-only";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { istDate } from "@/modules/marketing/rules";
import { type PeriodQuery, resolvePeriod } from "./period";
import { readTickets, windowOf } from "./service";
import { supportSummary } from "./support-rules";

/** Ticket totals only: no subject, message, customer or ticket number is returned, and nothing is written. */
export async function getSupportReport(actorId: string, query: PeriodQuery, now: Date = new Date()) {
  await assertPermission(actorId, "report.report.view");
  const period = resolvePeriod(query, istDate(now));
  const window = windowOf(period);
  const [tickets, staff] = await Promise.all([
    readTickets(window.lt),
    getDb().ticketMessage.groupBy({ by: ["ticketId"], where: { authorKind: "STAFF", createdAt: { lt: window.lt } }, _min: { createdAt: true } }),
  ]);
  const firstStaff = new Map(staff.map((s) => [s.ticketId, s._min.createdAt]));
  const rows = tickets.map((t) => ({ ...t, staffAt: firstStaff.get(t.id) ?? null }));
  return { period, refreshedAt: now, ...supportSummary(rows, window.gte, window.lt) };
}
export type SupportReport = Awaited<ReturnType<typeof getSupportReport>>;
