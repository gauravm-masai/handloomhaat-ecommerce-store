import { describe, expect, it } from "vitest";
import { median, type ReportTicket, supportSummary } from "@/modules/analytics/support-rules";

const at = (day: number, hour = 10) => new Date(Date.UTC(2026, 11, day, hour));
const ticket = (over: Partial<ReportTicket> = {}): ReportTicket => ({ createdAt: at(2), changes: [], humanAsked: false, staffAt: null, ratings: [], ...over });

describe("support report", () => {
  it("takes the middle of two central durations", () => {
    expect([median([]), median([5]), median([8, 2, 4, 30])]).toEqual([null, 5, 6]);
  });

  it("measures a reopened ticket to its final resolution and rates that round", () => {
    const reopened = ticket({
      staffAt: at(3),
      changes: [{ at: at(3), resolved: true }, { at: at(4), resolved: false }, { at: at(5), resolved: true }],
      ratings: [{ round: 1, score: 1 }, { round: 2, score: 4 }],
    });
    const report = supportSummary([reopened, ticket({ changes: [{ at: at(2, 12), resolved: true }] })], at(1), at(8));
    expect(report).toMatchObject({ opened: 2, resolved: 2, reopened: 1, outstanding: 0, handoffs: 1 });
    expect(report.human).toEqual({ resolved: 1, medianHours: 72, averageRating: 4, ratings: 1 });
    expect(report.ai).toEqual({ resolved: 1, medianHours: 2, averageRating: null, ratings: 0 });
  });

  it("does not see what happened after the close, and keeps an old open ticket outstanding", () => {
    const late = ticket({ changes: [{ at: at(9), resolved: true }] });
    expect(supportSummary([late], at(5), at(8))).toMatchObject({ opened: 0, resolved: 0, outstanding: 1 });
  });
});
