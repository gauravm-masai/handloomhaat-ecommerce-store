import { describe, expect, it } from "vitest";
import { publishBlockers } from "@/modules/catalog/staff/editor-rules";

const complete = { name: "Saree", categoryId: "c", weave: "Ilkal", state: "Karnataka", fabric: "Silk", weaverId: "w", photos: 1, hasPricedSku: true };

describe("what blocks publishing (PRD-03 J08)", () => {
  it("lets a complete product through", () => expect(publishBlockers(complete)).toEqual([]));

  it("lists everything missing together, with the tab that fixes each", () => {
    const all = publishBlockers({ name: "", categoryId: null, weave: null, state: "", fabric: null, weaverId: null, photos: 0, hasPricedSku: false });
    expect(all.map((b) => [b.label, b.tab])).toEqual([
      ["Product name", "details"],
      ["Category", "details"],
      ["Weave", "details"],
      ["Fabric", "details"],
      ["State of origin", "details"],
      ["Linked weaver", "details"],
      ["Cover photo", "images"],
      ["A priced SKU", "variants"],
    ]);
  });
});
