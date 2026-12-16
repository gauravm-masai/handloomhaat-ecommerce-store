import "server-only";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { istDate } from "@/modules/marketing/rules";
import { summariseFunnel } from "./funnel-rules";
import { type PeriodQuery, resolvePeriod } from "./period";
import { windowOf } from "./service";

const DAY = 86_400_000;

/** Customer and visit totals only: no name, email or visitor ID is returned, and nothing is written. */
export async function getCustomerReport(actorId: string, query: PeriodQuery, now: Date = new Date()) {
  await assertPermission(actorId, "report.report.view");
  const period = resolvePeriod(query, istDate(now));
  const window = windowOf(period);
  const db = getDb();
  const purchase = { checkoutAttempt: { purpose: "PURCHASE" as const } };
  const [registrations, buyers, events] = await Promise.all([
    db.customer.count({ where: { createdAt: window } }),
    db.order.groupBy({ by: ["customerId"], where: { ...purchase, confirmedAt: window } }),
    // A day either side, so a visit that crosses midnight is read whole.
    db.funnelEvent.findMany({
      where: { occurredAt: { gte: new Date(window.gte.getTime() - DAY), lt: new Date(window.lt.getTime() + DAY) } },
      select: { visitorId: true, step: true, occurredAt: true },
    }),
  ]);
  const returning = buyers.length
    ? await db.order.groupBy({ by: ["customerId"], where: { ...purchase, confirmedAt: { lt: window.gte }, customerId: { in: buyers.map((b) => b.customerId) } } })
    : [];
  return {
    period,
    refreshedAt: now,
    registrations,
    buyers: buyers.length,
    firstTime: buyers.length - returning.length,
    returning: returning.length,
    funnel: summariseFunnel(events.map((e) => ({ visitorId: e.visitorId, step: e.step, at: e.occurredAt })), window.gte, window.lt),
  };
}
export type CustomerReport = Awaited<ReturnType<typeof getCustomerReport>>;
