import { describe, expect, it } from "vitest";
import {
  directoryHref,
  hasDirectoryFilters,
  matchesDirectory,
  parseDirectoryQuery,
  sortMakers,
  type DirectoryMaker,
} from "@/modules/storefront/directory-query";

const maker = (over: Partial<DirectoryMaker> & { id: string; name: string }): DirectoryMaker => ({
  location: "Town",
  state: "Odisha",
  specialities: [],
  weaves: [],
  count: 0,
  ...over,
});
const pramila = maker({ id: "WV006", name: "Pramila Meher", location: "Bargarh", specialities: ["Sambalpuri Ikat", "Bandha"], weaves: ["Sambalpuri Ikat"], count: 2 });
const kavitha = maker({ id: "WV001", name: "Kavitha Elango", location: "Kanchipuram", state: "Tamil Nadu", specialities: ["Kanjeevaram", "Korvai"], weaves: ["Kanjeevaram"], count: 5 });
const q = (raw: Record<string, string>) => parseDirectoryQuery(raw);

describe("parseDirectoryQuery", () => {
  it("defaults to name order in a grid", () => {
    expect(q({})).toEqual({ q: "", state: null, weave: null, sort: "name", view: "grid" });
  });
  it("ignores unknown sorts and views, and trims and bounds text", () => {
    const parsed = q({ sort: "price", view: "cards", q: `  ${"x".repeat(300)}  ` });
    expect(parsed.sort).toBe("name");
    expect(parsed.view).toBe("grid");
    expect(parsed.q).toHaveLength(100);
  });
});

describe("matchesDirectory", () => {
  it("finds Pramila by a technique, a state and a weave together", () => {
    expect(matchesDirectory(pramila, q({ q: "bandha", state: "Odisha", weave: "Sambalpuri Ikat" }))).toBe(true);
    expect(matchesDirectory(kavitha, q({ q: "bandha", state: "Odisha", weave: "Sambalpuri Ikat" }))).toBe(false);
  });
  it("needs every word, in any case", () => {
    expect(matchesDirectory(pramila, q({ q: "BARGARH meher" }))).toBe(true);
    expect(matchesDirectory(pramila, q({ q: "bargarh kanjeevaram" }))).toBe(false);
  });
  it("does not turn a technique into a weave", () => {
    expect(matchesDirectory(pramila, q({ weave: "Bandha" }))).toBe(false);
  });
  it("matches nothing for nonsense", () => {
    expect(matchesDirectory(pramila, q({ q: "zzzzqq" }))).toBe(false);
  });
});

describe("sortMakers", () => {
  const makers = [pramila, kavitha, maker({ id: "WV002", name: "Mita Basak", state: "West Bengal", count: 5 })];
  const names = (sort: Parameters<typeof sortMakers>[1]) => sortMakers(makers, sort).map((m) => m.name);
  it("sorts by name both ways", () => {
    expect(names("name")).toEqual(["Kavitha Elango", "Mita Basak", "Pramila Meher"]);
    expect(names("name-desc")).toEqual(["Pramila Meher", "Mita Basak", "Kavitha Elango"]);
  });
  it("sorts by state then name, and by most pieces then name", () => {
    expect(names("state")).toEqual(["Pramila Meher", "Kavitha Elango", "Mita Basak"]);
    expect(names("pieces")).toEqual(["Kavitha Elango", "Mita Basak", "Pramila Meher"]);
  });
  it("breaks a full tie by id and does not change the input", () => {
    const twins = [maker({ id: "B", name: "Same" }), maker({ id: "A", name: "Same" })];
    expect(sortMakers(twins, "name").map((m) => m.id)).toEqual(["A", "B"]);
    expect(twins[0].id).toBe("B");
  });
});

describe("directoryHref", () => {
  it("leaves out defaults", () => {
    expect(directoryHref("/weavers", {})).toBe("/weavers");
    expect(directoryHref("/weavers", { sort: "name", view: "grid" })).toBe("/weavers");
  });
  it("round-trips a full query", () => {
    const href = directoryHref("/weavers", { q: "bandha", state: "Odisha", weave: "Sambalpuri Ikat", sort: "pieces", view: "list" });
    const params = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(q(params)).toEqual({ q: "bandha", state: "Odisha", weave: "Sambalpuri Ikat", sort: "pieces", view: "list" });
  });
  it("knows when a filter is on", () => {
    expect(hasDirectoryFilters(q({}))).toBe(false);
    expect(hasDirectoryFilters(q({ state: "Odisha" }))).toBe(true);
  });
});
