import { describe, expect, it } from "vitest";
import { lineConfigSchema } from "@/modules/cart/config";
import { shadeRgb, tintPixels } from "@/modules/cart/tint";

describe("the studio colour preview", () => {
  it("reads only a six-digit shade", () => {
    expect(shadeRgb("#0a1b2c")).toEqual([10, 27, 44]);
    expect(shadeRgb("#abc")).toBeNull();
    expect(shadeRgb("Peacock green")).toBeNull();
  });

  it("tints the middle of the picture and leaves the edges and the top alone", () => {
    const [w, h] = [20, 20];
    const grey = new Uint8ClampedArray(w * h * 4).fill(128);
    for (let i = 3; i < grey.length; i += 4) grey[i] = 255;
    const out = tintPixels(grey, w, h, "#ff0000");
    const at = (x: number, y: number) => (y * w + x) * 4;
    expect(out[at(0, 10)]).toBe(128); // outer tenth
    expect(out[at(10, 1)]).toBe(128); // top fifth
    expect(out[at(10, 15)]).toBeGreaterThan(out[at(10, 15) + 1]); // red now leads
    expect(grey[at(10, 15)]).toBe(128); // the input is untouched
  });

  it("returns an unchanged copy for a shade that is not a colour code", () => {
    const px = new Uint8ClampedArray([1, 2, 3, 255]);
    expect([...tintPixels(px, 1, 1, "Teal")]).toEqual([1, 2, 3, 255]);
  });
});

describe("a bag line saved before the studio", () => {
  it("still reads, and the studio's extra fields are optional", () => {
    expect(lineConfigSchema.safeParse({ stitching: null, customColour: null }).success).toBe(true);
    const full = lineConfigSchema.safeParse({
      stitching: { designs: "Princess cut" },
      customColour: "#112233",
      measurements: { bust: 144 },
      note: "Please add hooks",
      profile: { id: "5b1c1f06-0b27-4d9c-9c0a-6a4d1d6c2d11", version: 1 },
    });
    expect(full.success).toBe(true);
  });

  it("refuses measurements that are not whole quarter-inches", () => {
    expect(lineConfigSchema.safeParse({ stitching: null, customColour: null, measurements: { bust: 36.5 } }).success).toBe(false);
  });
});
