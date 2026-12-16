// The staff product directory's filters, with no database.
import { describe, expect, it } from "vitest";
import { categoryOptions, productQuerySchema, productSearch, withDescendants, type CategoryNode } from "@/modules/catalog/staff/query";

const node = (id: string, parentId: string | null, position = 0): CategoryNode => ({ id, name: id, parentId, position });
const tree = [node("Sarees", null), node("Silk", "Sarees", 2), node("Cotton", "Sarees", 1), node("Kanjeevaram", "Silk"), node("Men", null, 1)];

describe("categories", () => {
  it("include everything underneath", () => {
    expect(withDescendants(tree, "Sarees").sort()).toEqual(["Cotton", "Kanjeevaram", "Sarees", "Silk"]);
    expect(withDescendants(tree, "Men")).toEqual(["Men"]);
  });

  it("stop at a loop", () => {
    expect(withDescendants([node("a", "b"), node("b", "a")], "a").sort()).toEqual(["a", "b"]);
  });

  it("are listed in tree order with their paths", () => {
    expect(categoryOptions(tree).map((o) => o.label)).toEqual(["Sarees", "Sarees › Cotton", "Sarees › Silk", "Sarees › Silk › Kanjeevaram", "Men"]);
  });
});

describe("filters in the address", () => {
  it("ignore anything malformed", () => {
    const query = productQuerySchema.parse({ category: "x", status: "LIVE", page: "-2", sort: "sideways", q: ["a", "b"] });
    expect(query).toMatchObject({ category: "", status: "", page: 1, sort: "asc", q: "" });
  });

  it("leave defaults out", () => {
    expect(productSearch(productQuerySchema.parse({}))).toBe("");
    expect(productSearch(productQuerySchema.parse({ weave: "Kanjeevaram", fabric: "Silk", page: "2" }))).toBe("?weave=Kanjeevaram&fabric=Silk&page=2");
  });
});
