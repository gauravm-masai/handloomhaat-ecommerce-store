// Made-to-order work per weaver (PRD-08 J05), as it stood when the period closed.
// Pure, so it is tested without a database.
import { isOverdue } from "@/modules/artisans/job-rules";
import { istDate } from "@/modules/marketing/rules";

/** The order's packing, shipping and delivery times and promised India date are optional: without them a job stops at "Ready". */
export type Job = { weaverId: string; maker: string; due: string; readyAt: Date | null; promised?: string; packedAt?: Date | null; shippedAt?: Date | null; deliveredAt?: Date | null };
export type DeliveryRow = { weaverId: string; maker: string; delivered: number; onTime: number; late: number; lateDays: number; openLate: number };

export const STAGES = ["Being made", "Overdue", "Ready to pack", "Packed", "Shipped", "Delivered"] as const;
export type StageName = (typeof STAGES)[number];

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
export type MakerRow = { weaverId: string; maker: string; jobs: number; ready: number; overdue: number; inProgress: number };

const empty = (weaverId: string, maker: string): MakerRow => ({ weaverId, maker, jobs: 0, ready: 0, overdue: 0, inProgress: 0 });

/**
 * `close` is the instant the period ends and `lastDay` its last India date. Every
 * weaver is listed, so one with no work shows zero. A piece finished after the
 * close still counts as unfinished then.
 */
export function production(jobs: Job[], weavers: { id: string; name: string }[], close: Date, lastDay: string) {
  const rows = new Map(weavers.map((w) => [w.id, empty(w.id, w.name)]));
  const stages = new Map<StageName, number>(STAGES.map((n) => [n, 0]));
  const deliveries = new Map<string, DeliveryRow>(weavers.map((w) => [w.id, { weaverId: w.id, maker: w.name, delivered: 0, onTime: 0, late: 0, lateDays: 0, openLate: 0 }]));
  const before = (d: Date | null | undefined) => d != null && d < close;
  for (const job of jobs) {
    // The furthest step reached by the close.
    const stage: StageName = before(job.deliveredAt) ? "Delivered" : before(job.shippedAt) ? "Shipped" : before(job.packedAt) ? "Packed" : before(job.readyAt) ? "Ready to pack" : isOverdue("ASSIGNED", job.due, lastDay) ? "Overdue" : "Being made";
    stages.set(stage, (stages.get(stage) ?? 0) + 1);
    // Delivery against the date promised to the customer.
    const d = deliveries.get(job.weaverId) ?? { weaverId: job.weaverId, maker: job.maker, delivered: 0, onTime: 0, late: 0, lateDays: 0, openLate: 0 };
    if (job.promised && before(job.deliveredAt)) {
      const behind = daysBetween(job.promised, istDate(job.deliveredAt!));
      d.delivered++;
      if (behind > 0) {
        d.late++;
        d.lateDays += behind;
      } else d.onTime++;
    } else if (job.promised && job.promised < lastDay) d.openLate++;
    deliveries.set(job.weaverId, d);
    const row = rows.get(job.weaverId) ?? empty(job.weaverId, job.maker);
    const ready = job.readyAt !== null && job.readyAt < close;
    row.jobs++;
    if (ready) row.ready++;
    else if (isOverdue("ASSIGNED", job.due, lastDay)) row.overdue++;
    else row.inProgress++;
    rows.set(job.weaverId, row);
  }
  const makers = [...rows.values()].sort((a, b) => b.jobs - a.jobs || a.maker.localeCompare(b.maker));
  const sum = (pick: (r: MakerRow) => number) => makers.reduce((total, r) => total + pick(r), 0);
  const delivery = [...deliveries.values()].filter((d) => d.delivered + d.openLate > 0).sort((a, b) => b.delivered - a.delivered || a.maker.localeCompare(b.maker));
  const total = (pick: (r: DeliveryRow) => number) => delivery.reduce((n, r) => n + pick(r), 0);
  const delivered = total((r) => r.delivered);
  return {
    stages: STAGES.map((name) => ({ name, jobs: stages.get(name) ?? 0 })),
    delivery,
    deliveryTotals: { delivered, onTime: total((r) => r.onTime), late: total((r) => r.late), openLate: total((r) => r.openLate), averageDaysLate: total((r) => r.late) ? total((r) => r.lateDays) / total((r) => r.late) : 0 },
    makers,
    totals: { jobs: sum((r) => r.jobs), ready: sum((r) => r.ready), overdue: sum((r) => r.overdue), inProgress: sum((r) => r.inProgress) } };
}
