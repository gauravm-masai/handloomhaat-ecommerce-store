import { describe, expect, it } from "vitest";
import { isIndianPin, percentOfBase, promisedDate, quote } from "@/modules/pricing/quote";
import { findVariant, initialChoice, quotedVariant } from "@/modules/storefront/variants";

const rupees = (n: number) => n * 100;
const both = { stitching: true, customColour: true };

describe("quote (LLD section 6 examples)", () => {
  it("charges the minimum stitching fee up to ₹7,990 and 10% above it", () => {
    expect(quote(rupees(7990), { stitching: true, customColour: false }).stitchingPaise).toBe(rupees(799));
    expect(quote(rupees(8000), { stitching: true, customColour: false }).stitchingPaise).toBe(rupees(800));
    expect(quote(rupees(7991), { stitching: true, customColour: false }).stitchingPaise).toBe(rupees(799));
  });

  it("adds both options to ₹4,000: ₹799 and ₹1,000, in 27 days", () => {
    const q = quote(rupees(4000), both);
    expect([q.stitchingPaise, q.customColourPaise, q.totalPaise, q.days]).toEqual([rupees(799), rupees(1000), rupees(5799), 27]);
  });

  it("charges nothing extra and promises 5 days when nothing is chosen", () => {
    const q = quote(rupees(18500), { stitching: false, customColour: false });
    expect([q.totalPaise, q.days]).toEqual([rupees(18500), 5]);
  });

  it("takes the policy from settings, not from the code", () => {
    const q = quote(rupees(4000), both, { stitchingMinPaise: 100_000, stitchingBps: 2000, customColourBps: 5000, baseDays: 2, stitchingDays: 3, customColourDays: 4 });
    expect([q.stitchingPaise, q.customColourPaise, q.days]).toEqual([rupees(1000), rupees(2000), 9]);
  });

  it("rounds a percentage half up to a whole rupee", () => {
    // 10% of ₹12,345.50 is ₹1,234.55, so ₹1,235.
    expect(percentOfBase(1_234_550, 1000)).toBe(rupees(1235));
    // 25% of ₹10.02 is ₹2.505, so ₹3.
    expect(percentOfBase(1002, 2500)).toBe(rupees(3));
  });
});

describe("delivery date", () => {
  it("counts calendar days in India, across midnight UTC", () => {
    // 20:00 UTC on 14 Dec is 01:30 IST on 15 Dec; 5 days later is 20 December.
    expect(promisedDate(new Date("2026-12-14T20:00:00Z"), 5).iso).toBe("2026-12-20");
    expect(promisedDate(new Date("2026-12-14T20:00:00Z"), 5).label).toBe("20 December");
  });
});

describe("PIN code", () => {
  it.each([["560001", true], ["000001", false], ["56001", false], ["5600011", false], ["56 001", false], ["abcdef", false]])("%s -> %s", (pin, ok) => {
    expect(isIndianPin(pin)).toBe(ok);
  });
});

describe("choosing a variant", () => {
  const v = (colour: string, size: string, pricePaise: number) => ({ id: `${colour}${size}`, sku: `${colour}-${size}`, colour, size, pricePaise });
  const variants = [v("Indigo", "S", 100), v("Indigo", "M", 150), v("Red", "S", 120)];

  it("never picks a size for the shopper", () => {
    expect(initialChoice(variants, null)).toEqual({ colour: "Indigo", size: "" });
  });
  it("opens on the variant named in the address, and ignores one that does not exist", () => {
    expect(initialChoice(variants, "Red-S")).toEqual({ colour: "Red", size: "S" });
    expect(initialChoice(variants, "Nope")).toEqual({ colour: "Indigo", size: "" });
  });
  it("quotes the cheapest size of the colour until a size is chosen", () => {
    expect(quotedVariant(variants, "Indigo", "").sku).toBe("Indigo-S");
    expect(quotedVariant(variants, "Indigo", "M").sku).toBe("Indigo-M");
  });
  it("finds no variant for a pair that is not sold", () => {
    expect(findVariant(variants, "Red", "M")).toBeUndefined();
  });
});
