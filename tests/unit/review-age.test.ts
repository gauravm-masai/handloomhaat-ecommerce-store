import { describe, expect, it } from "vitest";
import { reviewAge } from "@/modules/support/review-age";

const now = new Date("2026-12-16T08:30:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);

describe("reviewAge", () => {
  it("is not overdue on the first day", () => {
    expect(reviewAge(ago(0), now)).toEqual({ days: 0, overdue: false, label: "today" });
    expect(reviewAge(ago(1), now)).toEqual({ days: 1, overdue: false, label: "1 day" });
  });
  it("is overdue from two days", () => {
    expect(reviewAge(ago(2), now).overdue).toBe(true);
    expect(reviewAge(ago(230), now).label).toBe("230 days");
  });
  it("never goes negative", () => {
    expect(reviewAge(ago(-1), now).days).toBe(0);
  });
});
