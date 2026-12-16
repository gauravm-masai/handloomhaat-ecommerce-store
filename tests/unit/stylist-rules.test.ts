import { describe, expect, it } from "vitest";
import { mergePrefs, mismatches, parseReply, safeProse, select, type Candidate } from "@/modules/stylist/rules";

const piece = (code: string, type: string, rupees: number, extra: Partial<Candidate> = {}): Candidate => ({
  code, name: code, type, weave: "Kanjeevaram", fabric: "Silk", occasion: "Wedding", state: "Tamil Nadu", colours: ["Maroon"], pricePaise: rupees * 100, ...extra,
});
const catalogue = [
  piece("S1", "saree", 18_000),
  piece("S2", "saree", 7_000, { fabric: "Cotton", weave: "Jamdani", occasion: "Everyday", colours: ["Indigo"] }),
  piece("S3", "saree", 9_000, { colours: ["Green"] }),
  piece("B1", "blouse", 1_500, { colours: ["Black"] }),
  piece("K1", "kurta", 2_000, { fabric: "Cotton" }),
];
const codes = (s: { picks: Candidate[] }) => s.picks.map((c) => c.code);

describe("what the stylist may show", () => {
  it("never goes over the budget or changes the kind of piece, whatever the model picked", () => {
    const result = select(catalogue, { type: "saree", budget: 8_000 }, ["S1", "K1", "made-up"]);
    expect(codes(result)).toEqual(["S2"]);
    expect(result.dropped).toBe(true);
  });

  it("labels an alternative and says the lowest price when nothing fits", () => {
    expect(mismatches(catalogue[1], { fabric: "Silk", colour: "Maroon", occasion: "Wedding" })).toEqual(["occasion", "fabric", "colour"]);
    expect(select(catalogue, { type: "saree", budget: 500 }, [])).toMatchObject({ picks: [], lowestPaise: 700_000 });
  });

  it("prices a look as two pieces together", () => {
    // S3 and a blouse would cost 10,500, so the next saree that leaves room for one is used.
    const look = select(catalogue, { look: true, budget: 10_000 }, ["S3"]);
    expect(look.look).toBe(true);
    expect(codes(look)).toEqual(["S2", "B1"]);
    expect(codes(select(catalogue, { look: true, budget: 11_000 }, ["S3", "B1"]))).toEqual(["S3", "B1"]);
  });

  it("keeps the piece the shopper chose, and falls back to single pieces when no partner fits", () => {
    expect(codes(select(catalogue, {}, [], "S1"))).toEqual(["S1", "B1"]);
    expect(select(catalogue, { look: true, type: "saree", budget: 7_500 }, []).look).toBe(false);
  });
});

describe("the model's reply", () => {
  it("keeps earlier wishes unless changed or removed", () => {
    expect(mergePrefs({ occasion: "Wedding", budget: 20_000, fabric: "Silk" }, { budget: 8_000.4, fabric: null })).toEqual({ occasion: "Wedding", budget: 8_000 });
  });

  it("is unusable unless it is the asked-for JSON", () => {
    expect(parseReply("Sure! Here are some sarees.")).toBeNull();
    expect(parseReply('```json\n{"onTopic":true,"preferences":{},"picks":["S1"],"reply":"Lovely."}\n```')?.picks).toEqual(["S1"]);
  });

  it("never shows the model's own prices, links or promises", () => {
    expect(safeProse("Silk holds pleats well.")).toBe(true);
    for (const bad of ["Only ₹900", "It costs 18500", "See https://x.test", "Delivery guaranteed", "In stock now"]) expect(safeProse(bad)).toBe(false);
  });
});
