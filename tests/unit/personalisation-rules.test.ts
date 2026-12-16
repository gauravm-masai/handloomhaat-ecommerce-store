import { describe, expect, it } from "vitest";
import { stitchingStillOffered } from "@/modules/cart/config";
import { dominantShade, isShade } from "@/modules/cart/shade";
import { personalisationSchema, stitchingProblem } from "@/modules/catalog/staff/personalisation-rules";
import { quote } from "@/modules/pricing/quote";

const rupees = (n: number) => n * 100;
const offered = { designs: ["Princess cut"], necklines: ["Round", "Boat"], sleeves: [], linings: [] };
const entered = { customColourAllowed: false, stitchingAllowed: true, stitching: { designs: [" Princess  cut ", "princess cut", ""], necklines: ["Round"], sleeves: ["Short"], linings: [] } };

describe("fees and days (PRD-03 J05 to J07)", () => {
  it("gives 5, 12, 20 and 27 days and ₹13,500 for both on ₹10,000", () => {
    const cases = [[false, false], [true, false], [false, true], [true, true]].map(([stitching, customColour]) => quote(rupees(10_000), { stitching, customColour }));
    expect(cases.map((q) => q.days)).toEqual([5, 12, 20, 27]);
    expect(cases.map((q) => q.totalPaise)).toEqual([10_000, 11_000, 12_500, 13_500].map(rupees));
  });

  it("charges stitching at ₹799 or 10%, whichever is higher", () => {
    expect([5000, 7990, 10_000].map((n) => quote(rupees(n), { stitching: true, customColour: false }).stitchingPaise)).toEqual([799, 799, 1000].map(rupees));
  });
});

describe("choices a product offers", () => {
  it("tidies typed lists and needs one of each for a saree only", () => {
    const tidy = personalisationSchema.parse(entered);
    expect(tidy.stitching.designs).toEqual(["Princess cut"]);
    expect(stitchingProblem(tidy, "Saree")).toEqual({ problem: "options", missing: ["Linings"] });
    expect(stitchingProblem(tidy, "kurta")).toEqual({ problem: "saree-only" });
    expect(stitchingProblem({ ...tidy, stitchingAllowed: false }, "kurta")).toBeNull();
  });

  it("finds saved blouse choices that are no longer what is offered", () => {
    const line = { designs: "Princess cut", necklines: "Boat" };
    expect(stitchingStillOffered(line, offered)).toBe(true);
    expect(stitchingStillOffered(line, { ...offered, necklines: ["Round"] })).toBe(false);
    expect(stitchingStillOffered(line, { ...offered, linings: ["Cotton"] })).toBe(false);
    expect(stitchingStillOffered(line, { ...offered, designs: [] })).toBe(false);
    expect(stitchingStillOffered(line, null)).toBe(false);
  });
});

describe("a shade from a photo", () => {
  const pixels = (...colours: number[][]) => colours.flat();
  const red = [200, 16, 32, 255];
  const white = [255, 255, 255, 255];

  it("takes the main colour, passing over a white background", () => {
    expect(dominantShade(pixels(white, white, white, red, red))).toBe("#c81020");
    expect(dominantShade(pixels(white, white))).toBe("#ffffff");
    expect(dominantShade(pixels([1, 2, 3, 0]))).toBeNull();
    expect(isShade("#c81020")).toBe(true);
    expect(isShade("red; x")).toBe(false);
  });
});
