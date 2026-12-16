import { describe, expect, it } from "vitest";
import { isOverdue, jobQuerySchema, jobRef, orderNumberIn, responseSchema } from "@/modules/artisans/job-rules";
import { landingPath, workspacesFor } from "@/modules/staff-auth/landing";

describe("production job rules", () => {
  it("is overdue only after the promised date, and never once ready", () => {
    expect(isOverdue("ASSIGNED", "2026-12-20", "2026-12-20")).toBe(false);
    expect(isOverdue("ASSIGNED", "2026-12-20", "2026-12-21")).toBe(true);
    expect(isOverdue("READY", "2026-12-20", "2026-12-21")).toBe(false);
  });

  it("finds an order number inside either reference", () => {
    expect(jobRef(123, 2)).toBe("JOB-123-2");
    expect([orderNumberIn("HH-000123"), orderNumberIn("job-123-2"), orderNumberIn("123"), orderNumberIn("Ikat saree")]).toEqual([123, 123, 123, null]);
  });

  it("reads a safe query and a bounded response", () => {
    expect(jobQuerySchema.parse({ view: "nonsense", maker: "x", page: "0" })).toEqual({ q: "", view: "", maker: "", page: 1 });
    expect(responseSchema.safeParse("   ").success).toBe(false);
    expect(responseSchema.safeParse("a".repeat(501)).success).toBe(false);
  });

  it("shows each person the queue their grants allow", () => {
    const tabs = (grants: string[]) => workspacesFor(new Set(grants)).flatMap((w) => w.tabs.map((t) => t.href));
    expect(tabs(["production.update"])).toEqual(["/internal/artisans/jobs"]);
    expect(tabs(["production.assigned.update"])).toEqual(["/internal/maker/work"]);
    expect(landingPath(new Set(["artisan.own.edit", "production.assigned.update"]))).toBe("/internal/maker/profile");
  });
});
