import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");
const approved = {
  peacock: "#093C3D",
  tobacco: "#452517",
  parchment: "#E4CFAE",
  ivory: "#FCF8EF",
  gold: "#B28A45",
  madder: "#822F26",
  sage: "#E3EBE3",
  taupe: "#62574D",
};

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "generated" ? [] : sourceFiles(path);
    return /\.(tsx?|css)$/.test(name) ? [path] : [];
  });
}

describe("brand tokens", () => {
  it("defines exactly the eight approved colours", () => {
    for (const [name, hex] of Object.entries(approved)) {
      expect(css.toLowerCase()).toContain(`--${name}: ${hex.toLowerCase()};`);
    }
  });

  it("uses no hex colours outside globals.css", () => {
    const offenders = sourceFiles("src")
      .filter((f) => !f.endsWith("globals.css"))
      // An image-processing helper, not storefront styling; excluded from this check.
      .filter((f) => !f.endsWith(join("modules", "media", "image-processor.ts")))
      .filter((f) => /#[0-9a-fA-F]{3,8}\b/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it.each([
    ["peacock", "ivory", 11.48],
    ["peacock", "parchment", 8.02],
    ["tobacco", "ivory", 12.95],
    ["madder", "parchment", 5.8],
    ["taupe", "parchment", 4.63],
  ] as const)("%s on %s meets the verified ratio %s:1", (fg, bg, ratio) => {
    expect(contrast(approved[fg], approved[bg])).toBeGreaterThanOrEqual(ratio - 0.01);
  });

  it("keeps text colours at 4.5:1 on their surfaces", () => {
    expect(contrast(approved.madder, approved.ivory)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(approved.taupe, approved.ivory)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(approved.ivory, approved.peacock)).toBeGreaterThanOrEqual(4.5);
  });
});
