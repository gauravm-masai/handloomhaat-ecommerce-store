import { describe, expect, it } from "vitest";
import { loginState, makerQuerySchema, makerSearch, newMakerSchema, parseSpecialities } from "@/modules/artisans/rules";
import { landingPath } from "@/modules/staff-auth/landing";

const maker = {
  id: "7f1f0a52-6c0e-4f3b-9a57-0c7a2f1f6b11",
  name: "  Meena   Test ",
  location: "Pochampally",
  state: "Telangana",
  specialities: "Ikat, ikat ,, Double ikat",
  story: "Fictional maker.",
};

describe("maker onboarding rules", () => {
  it("tidies the name and the list of crafts", () => {
    expect(newMakerSchema.parse(maker)).toMatchObject({ name: "Meena Test", specialities: ["Ikat", "Double ikat"] });
    expect(parseSpecialities("Korvai|Kanjeevaram")).toEqual(["Korvai", "Kanjeevaram"]);
  });

  it.each([
    ["name", "   "],
    ["name", "!!!"],
    ["location", ""],
    ["state", "Atlantis"],
    ["specialities", " , "],
    ["story", "  "],
  ])("rejects a bad %s", (field, value) => {
    const result = newMakerSchema.safeParse({ ...maker, [field]: value });
    expect(result.error?.issues[0]?.path[0]).toBe(field);
  });

  it("ignores a malformed address and leaves defaults out of it", () => {
    const query = makerQuerySchema.parse({ page: "-4", sort: "sideways", q: ["a"] });
    expect(query).toEqual({ q: "", state: "", sort: "asc", page: 1 });
    expect(makerSearch(query)).toBe("");
    expect(makerSearch({ ...query, state: "Tamil Nadu", page: 2 }, "abc")).toBe("?state=Tamil+Nadu&page=2&maker=abc");
  });

  it("describes a login without naming it", () => {
    expect(loginState(null)).toBe("none");
    expect(loginState({ status: "ACTIVE" })).toBe("linked");
    expect(loginState({ status: "DEACTIVATED" })).toBe("disabled");
  });

  it("lands an Artisan & Weaver Manager on their makers", () => {
    expect(landingPath(new Set(["catalog.view", "artisan.profile.manage"]))).toBe("/internal/artisans");
  });
});
