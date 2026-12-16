// The product editor's rules with no database.
import { describe, expect, it } from "vitest";
import { draftCode, missingForLive, missingPassport, productSchema, productSlug } from "@/modules/catalog/staff/editor-rules";

const blank = {
  categoryId: null, productType: "", description: "", weave: "", fabric: "", state: "", region: "", craft: "", occasion: "",
  technique: "", materials: "", dimensions: "", specifications: "", process: "", care: "",
  collectionIds: [], images: [], coverId: null, tryOnAllowed: false, tryOnImageId: null,
};

describe("a draft", () => {
  it("needs only a name", () => {
    expect(productSchema.safeParse({ ...blank, name: " Test  saree " }).data?.name).toBe("Test saree");
    expect(productSchema.safeParse({ ...blank, name: "  " }).success).toBe(false);
  });

  it("gets a code of its own and an address from its name", () => {
    expect(draftCode("a1b2c3")).toBe("HH-NEW-A1B2C3");
    expect(productSlug("Aruna Saree", "HH-NEW-A1", new Set())).toBe("aruna-saree");
    expect(productSlug("Aruna Saree", "HH-NEW-A1", new Set(["aruna-saree"]))).toBe("aruna-saree-hh-new-a1");
    expect(productSlug("साड़ी", "HH-NEW-A1", new Set())).toBe("hh-new-a1");
  });
});

describe("what is missing", () => {
  it("lists everything a published product would lose at once", () => {
    expect(missingForLive({ name: "A", categoryId: null, weave: "", state: "Goa", fabric: null, weaverId: "w", photos: 0 })).toEqual(["Category", "Weave", "Fabric", "Cover photo"]);
  });

  it("names the empty passport details", () => {
    expect(missingPassport({ technique: "Loom", materials: "Silk", dimensions: "6 m", specifications: "", process: null })).toEqual(["Specifications", "Production process", "Care instructions"]);
  });
});
