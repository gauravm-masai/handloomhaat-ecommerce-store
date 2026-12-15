import { describe, expect, it } from "vitest";
import { MAX_QUANTITY, configKey, priceLine, stitchingSummary } from "@/modules/cart/config";
import { DEFAULT_POLICY } from "@/modules/pricing/quote";

const plain = { stitching: null, customColour: null };
const stitched = { stitching: { designs: "Princess cut", necklines: "Round neck" }, customColour: null };

describe("configKey", () => {
  it("gives the same key for the same choices, however they are typed", () => {
    expect(configKey({ stitching: null, customColour: "  Deep  Red " })).toBe(configKey({ stitching: null, customColour: "deep red" }));
    expect(configKey(stitched)).toBe(configKey({ stitching: { necklines: "round neck", designs: "PRINCESS CUT" }, customColour: null }));
  });

  it("keeps different choices apart", () => {
    const keys = new Set([
      configKey(plain),
      configKey(stitched),
      configKey({ stitching: { designs: "Princess cut", necklines: "Boat neck" }, customColour: null }),
      configKey({ stitching: null, customColour: "Deep red" }),
      configKey({ ...stitched, customColour: "Deep red" }),
    ]);
    expect(keys.size).toBe(5);
  });
});

describe("priceLine", () => {
  it("charges stitching at ₹799 up to ₹7,990 and 10% above, for every unit", () => {
    expect(priceLine(799_000, stitched, 1, DEFAULT_POLICY).unitPaise).toBe(799_000 + 79_900);
    expect(priceLine(1_850_000, stitched, 2, DEFAULT_POLICY)).toMatchObject({ unitPaise: 1_850_000 + 185_000, totalPaise: 2 * (1_850_000 + 185_000) });
  });

  it("adds 25% and 15 days for a custom colour, from the base price", () => {
    const line = priceLine(1_000_000, { stitching: null, customColour: "Deep red" }, 1, DEFAULT_POLICY);
    expect(line.unitPaise).toBe(1_250_000);
    expect(line.quote.days).toBe(5 + 15);
  });

  it("adds nothing for a plain line", () => {
    expect(priceLine(500_000, plain, 3, DEFAULT_POLICY)).toMatchObject({ unitPaise: 500_000, totalPaise: 1_500_000 });
  });
});

describe("helpers", () => {
  it("reads the blouse choices as one line", () => {
    expect(stitchingSummary(stitched.stitching)).toBe("Princess cut, Round neck");
    expect(stitchingSummary(null)).toBe("");
  });
  it("limits one line to a sensible number of units", () => {
    expect(MAX_QUANTITY).toBeGreaterThan(1);
  });
});
