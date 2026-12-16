// Category rules with no database.
import { describe, expect, it } from "vitest";
import type { CategoryNode } from "@/modules/catalog/staff/query";
import { categorySchema, depthOf, freeSlug, parentProblem } from "@/modules/catalog/staff/taxonomy-rules";

const node = (id: string, parentId: string | null): CategoryNode => ({ id, name: id, parentId, position: 0 });
const tree = [node("a", null), node("b", "a"), node("c", "b"), node("d", null), node("e", "d")];

describe("moving a category", () => {
  it("cannot put it inside itself or anything under it", () => {
    for (const parent of ["a", "b", "c"]) expect(parentProblem(tree, "a", parent), parent).toBe("cycle");
    expect(parentProblem(tree, "a", null)).toBeNull();
  });

  it("stops at three levels, counting what moves with it", () => {
    expect(depthOf(tree, "c")).toBe(3);
    expect(parentProblem(tree, null, "c")).toBe("depth");
    expect(parentProblem(tree, null, "b")).toBeNull();
    expect(parentProblem(tree, "d", "b")).toBe("depth");
    expect(parentProblem(tree, "d", "a")).toBeNull();
    expect(parentProblem(tree, null, "zz")).toBe("missing");
  });
});

describe("names and addresses", () => {
  it("number an address that is taken", () => {
    expect(freeSlug("sarees", new Set())).toBe("sarees");
    expect(freeSlug("sarees", new Set(["sarees", "sarees-2"]))).toBe("sarees-3");
  });

  it("tidy a name and refuse one that cannot be used", () => {
    const parse = (name: string) => categorySchema.safeParse({ name, parentId: null, productIds: [] });
    expect(parse("  Silk   Sarees ").data?.name).toBe("Silk Sarees");
    for (const name of ["", "   ", "!!!", "Sarees > Silk", "x".repeat(61)]) expect(parse(name).success, name).toBe(false);
  });
});
