import { describe, expect, it } from "vitest";
import {
  isLive,
  matchesHeritage,
  parseHeritageQuery,
  parsePicks,
  parseStoryKind,
  pickHref,
  resolvePicks,
  subtotalPaise,
  type PieceChoice,
} from "@/modules/editorial/rules";

const now = new Date("2026-12-16T10:00:00Z");

describe("publication window", () => {
  it("shows only published items inside their dates", () => {
    expect(isLive({ status: "PUBLISHED", startsAt: null, endsAt: null }, now)).toBe(true);
    expect(isLive({ status: "DRAFT", startsAt: null, endsAt: null }, now)).toBe(false);
    expect(isLive({ status: "PAUSED", startsAt: null, endsAt: null }, now)).toBe(false);
    expect(isLive({ status: "PUBLISHED", startsAt: new Date("2026-12-17T00:00:00Z"), endsAt: null }, now)).toBe(false);
    expect(isLive({ status: "PUBLISHED", startsAt: null, endsAt: new Date("2026-12-16T10:00:00Z") }, now)).toBe(false);
    expect(isLive({ status: "PUBLISHED", startsAt: new Date("2026-12-01T00:00:00Z"), endsAt: new Date("2026-12-31T00:00:00Z") }, now)).toBe(true);
  });
});

describe("story filter", () => {
  it("accepts a known kind in any case and ignores the rest", () => {
    expect(parseStoryKind({ kind: "technique" })).toBe("TECHNIQUE");
    expect(parseStoryKind({ kind: "nonsense" })).toBeNull();
    expect(parseStoryKind({})).toBeNull();
  });
});

describe("heritage search", () => {
  const bandha = { name: "Sambalpuri Ikat", states: ["Odisha"], towns: ["Bargarh"], regions: ["East India"], techniques: ["Bandha"], makers: ["Pramila Meher"] };
  it("matches every word across name, place, technique and maker", () => {
    expect(matchesHeritage(bandha, parseHeritageQuery({ q: "bandha" }))).toBe(true);
    expect(matchesHeritage(bandha, parseHeritageQuery({ q: "bandha odisha" }))).toBe(true);
    expect(matchesHeritage(bandha, parseHeritageQuery({ q: "bandha kerala" }))).toBe(false);
  });
  it("combines the state choice with the search", () => {
    expect(matchesHeritage(bandha, parseHeritageQuery({ q: "bandha", state: "Odisha" }))).toBe(true);
    expect(matchesHeritage(bandha, parseHeritageQuery({ q: "bandha", state: "Kerala" }))).toBe(false);
  });
  it("trims and caps what it reads", () => {
    expect(parseHeritageQuery({ q: "  x ".padEnd(500, "y") }).q.length).toBe(100);
  });
});

const pieces: PieceChoice[] = [
  { code: "SAREE", optional: true, variants: [{ sku: "SAREE-1", size: "", pricePaise: 640000 }] },
  {
    code: "BLOUSE",
    optional: true,
    variants: [
      { sku: "BLOUSE-34", size: "34", pricePaise: 145000 },
      { sku: "BLOUSE-36", size: "36", pricePaise: 145000 },
    ],
  },
];

describe("look selection", () => {
  it("starts with everything selected and no size", () => {
    const p = parsePicks({}, pieces);
    expect(p.get("SAREE")).toEqual({ on: true, sku: "" });
    expect(p.get("BLOUSE")).toEqual({ on: true, sku: "" });
  });
  it("restores choices from the address and ignores a size the piece does not have", () => {
    const p = parsePicks({ pick: ["BLOUSE:BLOUSE-36", "SAREE:BOGUS"] }, pieces);
    expect(p.get("BLOUSE")).toEqual({ on: true, sku: "BLOUSE-36" });
    expect(p.get("SAREE")).toEqual({ on: true, sku: "" });
    expect(parsePicks({ pick: ["SAREE"] }, pieces).get("BLOUSE")?.on).toBe(false);
  });
  it("rejects a missing size before anything is added", () => {
    expect(resolvePicks(pieces, [{ code: "SAREE", sku: null }, { code: "BLOUSE", sku: null }])).toEqual({ ok: false, reason: "size", code: "BLOUSE" });
  });
  it("prices the lines from the look, not the browser", () => {
    const r = resolvePicks(pieces, [{ code: "SAREE", sku: "ignored" }, { code: "BLOUSE", sku: "BLOUSE-36" }]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(subtotalPaise(r.lines)).toBe(785000);
  });
  it("refuses an empty choice, a stranger and a repeat", () => {
    expect(resolvePicks(pieces, [])).toEqual({ ok: false, reason: "empty" });
    expect(resolvePicks(pieces, [{ code: "OTHER", sku: null }])).toEqual({ ok: false, reason: "invalid" });
    expect(resolvePicks(pieces, [{ code: "SAREE", sku: null }, { code: "SAREE", sku: null }])).toEqual({ ok: false, reason: "invalid" });
  });
  it("requires a piece that is not optional", () => {
    const fixed = pieces.map((p) => (p.code === "SAREE" ? { ...p, optional: false } : p));
    expect(resolvePicks(fixed, [{ code: "BLOUSE", sku: "BLOUSE-34" }])).toEqual({ ok: false, reason: "invalid" });
  });
  it("builds a return address that keeps the choices", () => {
    expect(pickHref("/lookbook/x", [{ code: "A", sku: "" }, { code: "B", sku: "B-36" }])).toBe("/lookbook/x?pick=A&pick=B%3AB-36");
    expect(pickHref("/lookbook/x", [])).toBe("/lookbook/x");
  });
});

// ───────────── The starting content and the words the pages use ─────────────
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { editorialFile } from "@/modules/editorial/seed";

const strings = new Set((JSON.parse(readFileSync("data/content/strings.json", "utf8")) as { key: string }[]).map((r) => r.key));
const files = (path: string): string[] => (statSync(path).isFile() ? [path] : readdirSync(path).flatMap((n) => files(join(path, n))));

describe("starting editorial content", () => {
  const parsed = editorialFile.parse(JSON.parse(readFileSync("data/content/editorial.json", "utf8")));
  it("has six stories and four looks with one featured story", () => {
    expect(parsed.stories).toHaveLength(6);
    expect(parsed.looks).toHaveLength(4);
    expect(parsed.stories.filter((s) => s.featured)).toHaveLength(1);
  });
  it("uses unique addresses and links each look to a story it ships with", () => {
    const slugs = parsed.stories.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const l of parsed.looks) if (l.story) expect(slugs).toContain(l.story);
  });
  it("keeps prices out of the copy", () => {
    const text = JSON.stringify(parsed);
    expect(text).not.toMatch(/₹|\bRs\.?\s?\d/);
  });
});

describe("words the lookbook screen asks for", () => {
  it("exist in the starting content, for the page and for the client component", () => {
    const missing: string[] = [];
    const roots = ["src/components/editorial", "src/app/(store)/stories", "src/app/(store)/weaves", "src/app/(store)/regions", "src/app/(store)/lookbook"];
    for (const f of roots.flatMap(files).filter((f) => f.endsWith(".tsx"))) {
      const text = readFileSync(f, "utf8");
      // Client components ask t("size.label") for "lookbook.size.label"; the error screen asks t(`${prefix}.error.heading`).
      if (/LookBuilder\.tsx$/.test(f)) {
        for (const m of text.matchAll(/\bt\(\s*"([\w.-]+)"/g)) if (!strings.has(`lookbook.${m[1]}`)) missing.push(`${f}: lookbook.${m[1]}`);
        for (const reason of ["empty", "unavailable", "limit", "invalid", "size", "signin", "price"]) if (!strings.has(`lookbook.error.${reason}`)) missing.push(`lookbook.error.${reason}`);
      }
    }
    for (const prefix of ["stories", "heritage", "regions", "lookbook"]) for (const k of ["error.heading", "error.body", "error.retry", "loading"]) if (!strings.has(`${prefix}.${k}`)) missing.push(`${prefix}.${k}`);
    for (const prefix of ["stories", "heritage", "lookbook"]) for (const k of ["heading", "body", "link"]) if (!strings.has(`${prefix}.unavailable.${k}`)) missing.push(`${prefix}.unavailable.${k}`);
    for (const k of ["MAKER", "TECHNIQUE", "OCCASION"]) if (!strings.has(`stories.kind.${k}`)) missing.push(`stories.kind.${k}`);
    expect(missing).toEqual([]);
  });
});
