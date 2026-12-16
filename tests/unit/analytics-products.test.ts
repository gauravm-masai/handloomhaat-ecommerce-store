import { describe, expect, it } from "vitest";
import { type SoldLine, summarise } from "@/modules/analytics/products-rules";

const line = (over: Partial<SoldLine> = {}): SoldLine => ({
  productId: "p1", name: "Silk saree", at: new Date("2026-12-01"), category: "Sarees", weave: "Kanjeevaram", fabric: "Silk", state: "Tamil Nadu",
  makerId: "m1", maker: "Meena", quantity: 1, basePaise: 1_000_000, discountPaise: 0, pointsPaise: 0, colourPaise: 0, stitchingPaise: 0, couponPaise: 0,
  colour: false, stitched: false, ...over,
});

const lines = [
  line({ colour: true, stitched: true, colourPaise: 250_000, stitchingPaise: 100_000, discountPaise: 50_000 }),
  line({ productId: "p2", name: "Cotton stole", weave: "Ikat", fabric: "Cotton", state: "Telangana", makerId: "m2", maker: "Ravi", quantity: 3, basePaise: 300_000, couponPaise: 20_000 }),
];

describe("product and craft demand", () => {
  it("adds up to the booked amount and counts a doubly personalised unit once", () => {
    const all = summarise(lines, {});
    expect(all).toMatchObject({ units: 4, personalised: 1, customColour: 1, stitched: 1, both: 1 });
    expect(all).toMatchObject({ merchandisePaise: 1_250_000, colourPaise: 250_000, stitchingPaise: 100_000, couponPaise: 20_000, bookedPaise: 1_580_000 });
  });

  it("ranks by units or by merchandise value", () => {
    expect(summarise(lines, {}).rows.map((r) => r.name)).toEqual(["Cotton stole", "Silk saree"]);
    expect(summarise(lines, { sort: "value" }).rows.map((r) => r.name)).toEqual(["Silk saree", "Cotton stole"]);
  });

  it("applies every filter together and keeps a choice the dates no longer hold", () => {
    expect(summarise(lines, { weave: "Kanjeevaram", maker: "m1" })).toMatchObject({ units: 1, total: 1, filtered: true });
    expect(summarise(lines, { weave: "Kanjeevaram", maker: "m2" }).total).toBe(0);
    expect(summarise(lines, { fabric: "Linen" }).options.fabric.map((o) => o.value)).toEqual(["Cotton", "Linen", "Silk"]);
  });

  it("keeps one row for a renamed product, under its latest name", () => {
    const renamed = summarise([line(), line({ name: "Temple border saree", at: new Date("2026-12-05"), maker: "Meena R" })], {});
    expect(renamed.rows).toMatchObject([{ name: "Temple border saree", maker: "Meena R", units: 2 }]);
  });

  it("pages ten products at a time", () => {
    const many = Array.from({ length: 23 }, (_, i) => line({ productId: `p${i}`, name: `Saree ${i}` }));
    const last = summarise(many, { page: "9" });
    expect([last.page, last.pages, last.rows.length, last.rows[0].rank]).toEqual([3, 3, 3, 21]);
  });
});
