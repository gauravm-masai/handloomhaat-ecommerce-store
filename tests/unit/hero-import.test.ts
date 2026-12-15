import { describe, expect, it } from "vitest";
import type { CsvRow } from "@/modules/catalog/import/csv";
import { planHeroes } from "@/modules/content/import/heroes";

const lookups = {
  products: new Map([["HH-SAR-002", { weaverCode: "WV002", weave: "Jamdani" }]]),
  weavers: new Set(["WV002", "WV003"]),
};
const templates = { discoverPrimaryLabel: "Explore {weave}" };
const cells = {
  filename: "06-HH-SAR-002.png", product_code: "HH-SAR-002", skus: "", product: "", colour: "", weaver_code: "WV002",
  maker: "", town: "", state: "", theme: "Everyday cotton", headline: "A garden in white and red",
  description: "Shiuli Jamdani Saree.", primary_cta: "Shop this look", primary_type: "product", primary_target: "",
  secondary_cta: "Meet the maker", secondary_type: "weaver", secondary_target: "", alt: "Model wearing the saree.",
  focal_x_pct: "50", focal_y_pct: "28", story_type: "INSPIRE", status: "PUBLISHED", source: "AI-generated styling", review: "",
};
const row = (over: Record<string, string> = {}, n = 2): CsvRow => ({ row: n, cells: { ...cells, ...over } });

describe("planHeroes", () => {
  it("accepts a good Inspire row as written", () => {
    const { slides, rejections } = planHeroes([row()], lookups, templates);
    expect(rejections).toEqual([]);
    expect(slides[0].primary).toEqual({ label: "Shop this look", kind: "PRODUCT", ref: null });
    expect(slides[0].secondary).toEqual({ label: "Meet the maker", kind: "WEAVER" });
    expect(slides[0].code).toBe("06-HH-SAR-002");
  });
  it("sends a Discover slide to the weave and moves the piece to the second action", () => {
    const { slides } = planHeroes([row({ story_type: "DISCOVER" })], lookups, templates);
    expect(slides[0].primary).toEqual({ label: "Explore Jamdani", kind: "TERM", ref: "WEAVE:Jamdani" });
    expect(slides[0].secondary).toEqual({ label: "Shop this look", kind: "PRODUCT" });
  });
  it("rejects a draft: there is no draft state", () => {
    const { slides, rejections } = planHeroes([row({ status: "DRAFT" })], lookups, templates);
    expect(slides).toEqual([]);
    expect(rejections[0].reason).toContain("PUBLISHED");
  });
  it.each([
    [{ product_code: "HH-NOPE-1" }, "not a product on sale"],
    [{ weaver_code: "WV003" }, "does not make"],
    [{ weaver_code: "WV999" }, "not a known maker"],
    [{ story_type: "SHOUT" }, "story_type"],
    [{ focal_x_pct: "120" }, "focal_x_pct"],
    [{ filename: "../x.png" }, "filename"],
  ])("rejects %j with a reason naming the problem", (over, reason) => {
    const { slides, rejections } = planHeroes([row(over)], lookups, templates);
    expect(slides).toEqual([]);
    expect(rejections[0].reason).toContain(reason);
    expect(rejections[0].row).toBe(2);
  });
  it("keeps good rows when another is bad, and rejects a repeated file", () => {
    const { slides, rejections } = planHeroes([row(), row({}, 3), row({ product_code: "X", filename: "b.png" }, 4)], lookups, templates);
    expect(slides).toHaveLength(1);
    expect(rejections.map((r) => r.row)).toEqual([3, 4]);
  });
});
