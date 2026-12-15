import { describe, expect, it } from "vitest";
import { formatInr } from "@/lib/money";
import { pluralise } from "@/lib/plural";
import { isSitePath, parseTermRef, resolveLink, termHref, termRef } from "@/modules/content/links";
import { mediaUrl } from "@/modules/content/media";
import { createStrings } from "@/modules/content/strings";
import { vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("money", () => {
  it("formats paise with Indian grouping and drops empty paise", () => {
    expect(formatInr(1850000n)).toBe("₹18,500");
    expect(formatInr(14500000n)).toBe("₹1,45,000");
    expect(formatInr(519950n)).toBe("₹5,199.50");
    expect(formatInr(0n)).toBe("₹0");
  });
});

describe("pluralise", () => {
  it("uses the singular for one", () => {
    const copy = { one: "{n} piece", other: "{n} pieces" };
    expect(pluralise(copy, 1)).toBe("1 piece");
    expect(pluralise(copy, 0)).toBe("0 pieces");
    expect(pluralise(copy, 12)).toBe("12 pieces");
  });
});

describe("links", () => {
  it("builds listing links with encoded filters", () => {
    expect(termHref("WEAVE", "Pochampally Ikat")).toBe("/products?weave=Pochampally%20Ikat");
    expect(termHref("STATE", "Jammu and Kashmir")).toBe("/products?state=Jammu%20and%20Kashmir");
  });
  it("round-trips a term reference and rejects bad ones", () => {
    expect(parseTermRef(termRef("FABRIC", "Silk Cotton"))).toEqual({ kind: "FABRIC", name: "Silk Cotton" });
    expect(parseTermRef("NOPE:Silk")).toBeNull();
    expect(parseTermRef("WEAVE:")).toBeNull();
    expect(parseTermRef("WEAVE")).toBeNull();
  });
  it("allows only this site's paths and anchors", () => {
    expect(isSitePath("/weaves")).toBe(true);
    expect(isSitePath("#shop")).toBe(true);
    expect(isSitePath("//evil.example")).toBe(false);
    expect(isSitePath("https://evil.example")).toBe(false);
    expect(isSitePath("javascript:alert(1)")).toBe(false);
  });
  it("resolves stored links and refuses missing targets", () => {
    const ctx = { productSlug: "aruna-saree", weaverSlug: "kavitha" };
    expect(resolveLink({ kind: "PRODUCT", ref: null }, ctx)).toBe("/products/aruna-saree");
    expect(resolveLink({ kind: "WEAVER", ref: null }, ctx)).toBe("/weavers/kavitha");
    expect(resolveLink({ kind: "PRODUCT", ref: null }, {})).toBeNull();
    expect(resolveLink({ kind: "TERM", ref: "WEAVE:Kanjeevaram" }, ctx)).toBe("/products?weave=Kanjeevaram");
    expect(resolveLink({ kind: "PATH", ref: "https://x.example" }, ctx)).toBeNull();
  });
});

describe("media url", () => {
  it("points at the public bucket and encodes each part", () => {
    expect(mediaUrl("heroes/a b.png", "https://x.supabase.co/")).toBe(
      "https://x.supabase.co/storage/v1/object/public/handloomhaat-catalog/heroes/a%20b.png",
    );
  });
});

describe("strings", () => {
  const rows = [
    { key: "a.hello", text: "Hello {name}", href: null },
    { key: "a.go", text: "Go", href: "/go" },
  ];
  it("fills values, returns links and groups by prefix", () => {
    const s = createStrings(rows);
    expect(s.text("a.hello", { name: "Asha" })).toBe("Hello Asha");
    expect(s.link("a.go")).toEqual({ label: "Go", href: "/go" });
    expect(s.group("a")).toEqual({ hello: "Hello {name}", go: "Go" });
  });
  it("reports a missing key and shows nothing, never the key", () => {
    const missing: string[] = [];
    const s = createStrings(rows, (k) => missing.push(k));
    expect(s.text("a.nope")).toBe("");
    expect(missing).toEqual(["a.nope"]);
  });
});

describe("newsletter sign-up validation", () => {
  it("rejects a bad address before touching the database", async () => {
    const { subscribe } = await import("@/modules/newsletter/subscribe");
    expect(await subscribe("not-an-email")).toEqual({ kind: "invalid" });
    expect(await subscribe("")).toEqual({ kind: "invalid" });
    expect(await subscribe(null)).toEqual({ kind: "invalid" });
  });
});

describe("map markers", () => {
  it("places the extremes of the outline at its edges and keeps every weaving centre inside", async () => {
    const { markerPercent } = await import("@/modules/content/map");
    const { readFileSync } = await import("node:fs");
    const nw = markerPercent(68.1, 37.1);
    const se = markerPercent(97.4, 6.75);
    expect(nw.x).toBeLessThan(2);
    expect(nw.y).toBeLessThan(2);
    expect(se.x).toBeGreaterThan(98);
    expect(se.y).toBeGreaterThan(98);
    const { markers } = JSON.parse(readFileSync("data/content/map.json", "utf8")) as { markers: Record<string, [number, number]> };
    for (const [lon, lat] of Object.values(markers)) {
      const { x, y } = markerPercent(lon, lat);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(100);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(100);
    }
  });
});
