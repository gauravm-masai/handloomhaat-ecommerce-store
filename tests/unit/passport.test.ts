import { describe, expect, it } from "vitest";
import { passportOf, passportRows, purchasedPassport } from "@/modules/catalog/passport";
import { linkQuerySchema, linkSearch } from "@/modules/artisans/link-rules";

const product = { code: "HH-1", state: "Telangana", region: null, weave: "Ikat", technique: "Double ikat", materials: "", care: "Dry clean" };

describe("craft passport", () => {
  it("leaves out what is missing and keeps the shown order", () => {
    expect(passportRows(passportOf(product, "Meena"))).toEqual([
      ["product", "HH-1"],
      ["origin", "Telangana"],
      ["weaver", "Meena"],
      ["weave", "Ikat"],
      ["technique", "Double ikat"],
      ["care", "Dry clean"],
    ]);
  });

  it("reads an order's own copy, and only its frozen facts when it has none", () => {
    const line = { weaverName: "Meena", weave: "Ikat", state: "Telangana" };
    expect(purchasedPassport({ passport: passportOf(product, "Meena") }, line)).toMatchObject({ technique: "Double ikat" });
    expect(purchasedPassport({ sku: "old" }, line)).toEqual({ origin: "Telangana", weaver: "Meena", weave: "Ikat" });
  });

  it("ignores a malformed product link address", () => {
    const query = linkQuerySchema.parse({ link: "maybe", status: "GONE", page: "x" });
    expect(query).toEqual({ q: "", link: "", status: "", page: 1 });
    expect(linkSearch({ ...query, link: "unlinked", page: 2 })).toBe("?link=unlinked&page=2");
  });
});
