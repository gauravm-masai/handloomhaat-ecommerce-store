import { describe, expect, it } from "vitest";
import { chipsThatFit, chipWidth } from "@/modules/storefront/chips";

describe("chipsThatFit", () => {
  it("keeps the leading chips that fit on one line", () => {
    const labels = ["Black", "Blue", "Blush Pink", "Bottle Green", "Brick Red", "Burgundy", "Champagne", "Aqua", "Amber"];
    const n = chipsThatFit(labels, 700);
    const used = labels.slice(0, n).reduce((sum, l) => sum + chipWidth(l), 0) + (n - 1) * 12;
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(labels.length);
    expect(used).toBeLessThanOrEqual(700);
  });
  it("shows at least one, and all when there is room", () => {
    expect(chipsThatFit(["A very long colour name indeed"], 10)).toBe(1);
    expect(chipsThatFit(["Red", "Blue"], 2000)).toBe(2);
    expect(chipsThatFit([], 500)).toBe(0);
  });
});
