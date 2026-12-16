import "server-only";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { istDate } from "@/modules/marketing/rules";
import { production } from "./artisans-rules";
import { type PeriodQuery, resolvePeriod } from "./period";
import { windowOf } from "./service";

/** The made-to-order jobs assigned in the period, by weaver. Aggregates only; nothing is written. */
export async function getProduction(actorId: string, query: PeriodQuery, now: Date = new Date()) {
  await assertPermission(actorId, "report.report.view");
  const period = resolvePeriod(query, istDate(now));
  const window = windowOf(period);
  const db = getDb();
  const [rows, weavers] = await Promise.all([
    db.productionJob.findMany({
      // A cancelled order's work is not wanted, as in the job queue.
      where: { createdAt: window, orderItem: { order: { status: { not: "CANCELLED" } } } },
      select: { weaverId: true, dueDate: true, readyAt: true, orderItem: { select: { weaverName: true } } },
    }),
    db.weaver.findMany({ select: { id: true, name: true } }),
  ]);
  const jobs = rows.map((j) => ({ weaverId: j.weaverId, maker: j.orderItem.weaverName, due: j.dueDate.toISOString().slice(0, 10), readyAt: j.readyAt }));
  return { period, refreshedAt: now, ...production(jobs, weavers, window.lt, period.to) };
}
export type Production = Awaited<ReturnType<typeof getProduction>>;
