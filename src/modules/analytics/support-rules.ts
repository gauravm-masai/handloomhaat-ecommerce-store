// Ticket results for the Business Owner (PRD-08 J07), as they stood when the
// period closed. Chats without a ticket never appear. Pure, so it is tested
// without a database.
import type { TicketLife } from "./metrics";

export type ReportTicket = TicketLife & {
  /** A person was asked for when it was raised. */
  humanAsked: boolean;
  /** The first time an executive wrote or acted on it. */
  staffAt: Date | null;
  /** One per round: the first submission is round 1, and each reopening starts another. */
  ratings: { round: number; score: number }[];
};

export type Group = { resolved: number; medianHours: number | null; averageRating: number | null; ratings: number };

/** The middle value, or half-way between the two middle ones. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

const group = (rows: { hours: number; score: number | null }[]): Group => {
  const scores = rows.flatMap((r) => (r.score === null ? [] : [r.score]));
  return {
    resolved: rows.length,
    medianHours: median(rows.map((r) => r.hours)),
    averageRating: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    ratings: scores.length,
  };
};

export function supportSummary(tickets: ReportTicket[], start: Date, close: Date) {
  let opened = 0;
  let reopened = 0;
  let outstanding = 0;
  let handoffs = 0;
  const resolved: { human: boolean; hours: number; score: number | null }[] = [];

  for (const t of tickets) {
    if (t.createdAt >= close) continue;
    const changes = t.changes.filter((c) => c.at < close).sort((a, b) => a.at.getTime() - b.at.getTime());
    const last = changes.at(-1);
    const humanBy = (instant: Date) => t.humanAsked || (t.staffAt !== null && t.staffAt <= instant);

    if (t.createdAt >= start) {
      opened++;
      if (humanBy(close)) handoffs++;
    }
    if (changes.some((c) => !c.resolved && c.at >= start)) reopened++;
    if (!last?.resolved) {
      outstanding++;
    } else if (last.at >= start) {
      const round = 1 + changes.filter((c) => !c.resolved).length;
      resolved.push({
        human: humanBy(last.at),
        hours: (last.at.getTime() - t.createdAt.getTime()) / 3_600_000,
        score: t.ratings.find((r) => r.round === round)?.score ?? null,
      });
    }
  }
  return {
    opened,
    resolved: resolved.length,
    reopened,
    outstanding,
    handoffs,
    ai: group(resolved.filter((r) => !r.human)),
    human: group(resolved.filter((r) => r.human)),
  };
}
