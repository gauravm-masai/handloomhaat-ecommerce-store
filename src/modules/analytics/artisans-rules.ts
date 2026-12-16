// Made-to-order work per weaver (PRD-08 J05), as it stood when the period closed.
// Pure, so it is tested without a database.
import { isOverdue } from "@/modules/artisans/job-rules";

export type Job = { weaverId: string; maker: string; due: string; readyAt: Date | null };
export type MakerRow = { weaverId: string; maker: string; jobs: number; ready: number; overdue: number; inProgress: number };

const empty = (weaverId: string, maker: string): MakerRow => ({ weaverId, maker, jobs: 0, ready: 0, overdue: 0, inProgress: 0 });

/**
 * `close` is the instant the period ends and `lastDay` its last India date. Every
 * weaver is listed, so one with no work shows zero. A piece finished after the
 * close still counts as unfinished then.
 */
export function production(jobs: Job[], weavers: { id: string; name: string }[], close: Date, lastDay: string) {
  const rows = new Map(weavers.map((w) => [w.id, empty(w.id, w.name)]));
  for (const job of jobs) {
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
  return { makers, totals: { jobs: sum((r) => r.jobs), ready: sum((r) => r.ready), overdue: sum((r) => r.overdue), inProgress: sum((r) => r.inProgress) } };
}
