import { describe, expect, it } from "vitest";
import { istDay, pickLines, selectHero, type HeroCandidate } from "@/modules/storefront/hero-select";

const base: Omit<HeroCandidate, "id" | "story"> = {
  pinned: false, fallback: false, paused: false, startsAt: null, endsAt: null, weave: null, state: null,
};
const slide = (id: string, story: HeroCandidate["story"], extra: Partial<HeroCandidate> = {}): HeroCandidate => ({
  ...base, id, story, ...extra,
});
const NOW = new Date("2026-12-16T06:00:00Z");

const pool = [
  slide("i1", "INSPIRE", { weave: "A", state: "X" }),
  slide("i2", "INSPIRE", { weave: "B", state: "Y" }),
  slide("d1", "DISCOVER", { weave: "A", state: "Z" }),
  slide("d2", "DISCOVER", { weave: "C", state: "W" }),
  slide("c1", "CONNECT", { weave: "D", state: "V" }),
  slide("brand", "INSPIRE", { fallback: true }),
];

describe("selectHero", () => {
  it("gives one slide per story, in order", () => {
    const ids = selectHero(pool, NOW, false);
    expect(ids).toHaveLength(3);
    expect(ids[0]).toMatch(/^i/);
    expect(ids[1]).toMatch(/^d/);
    expect(ids[2]).toBe("c1");
  });
  it("is stable within an hour and changes across hours", () => {
    expect(selectHero(pool, NOW, false)).toEqual(selectHero(pool, new Date(NOW.getTime() + 59 * 60_000), false));
    const hours = new Set(
      Array.from({ length: 12 }, (_, h) => selectHero(pool, new Date(NOW.getTime() + h * 3_600_000), false).join()),
    );
    expect(hours.size).toBeGreaterThan(1);
  });
  it("avoids repeating a weave while there is a choice", () => {
    for (let d = 0; d < 6; d++) {
      const ids = selectHero(pool, new Date(NOW.getTime() + d * 86_400_000), false);
      expect(ids.includes("i1") && ids.includes("d1")).toBe(false);
    }
  });
  it("always uses a pinned slide for its story", () => {
    const pinned = pool.map((s) => (s.id === "d2" ? { ...s, pinned: true } : s));
    for (let d = 0; d < 4; d++) {
      expect(selectHero(pinned, new Date(NOW.getTime() + d * 86_400_000), false)[1]).toBe("d2");
    }
  });
  it("drops paused, not yet started and expired slides", () => {
    const only = [
      slide("i1", "INSPIRE", { paused: true }),
      slide("d1", "DISCOVER", { startsAt: new Date("2026-12-20T00:00:00Z") }),
      slide("c1", "CONNECT", { endsAt: new Date("2026-12-01T00:00:00Z") }),
      slide("brand", "INSPIRE", { fallback: true }),
    ];
    expect(selectHero(only, NOW, false)).toEqual(["brand"]);
  });
  it("opens a first visit on the brand slide in place of Inspire", () => {
    const ids = selectHero(pool, NOW, true);
    expect(ids[0]).toBe("brand");
    expect(ids).toHaveLength(3);
    expect(ids.some((id) => id.startsWith("i"))).toBe(false);
  });
  it("returns nothing when no slide is valid", () => {
    expect(selectHero([slide("i1", "INSPIRE", { paused: true })], NOW, false)).toEqual([]);
  });
  it("draws different brand lines for the slides, the same all hour, new lines the next", () => {
    const first = pickLines(24, 3, NOW);
    expect(new Set(first).size).toBe(3);
    expect(pickLines(24, 3, new Date(NOW.getTime() + 59 * 60_000))).toEqual(first);
    const hours = new Set(Array.from({ length: 12 }, (_, h) => pickLines(24, 3, new Date(NOW.getTime() + h * 3_600_000)).join()));
    expect(hours.size).toBeGreaterThan(1);
    expect(pickLines(0, 3, NOW)).toEqual([]);
    expect(pickLines(2, 3, NOW)).toHaveLength(3);
  });
  it("changes day at midnight in India, not UTC", () => {
    expect(istDay(new Date("2026-12-15T18:29:00Z"))).toBe(istDay(new Date("2026-12-15T00:00:00Z")));
    expect(istDay(new Date("2026-12-15T18:31:00Z"))).toBe(istDay(new Date("2026-12-15T00:00:00Z")) + 1);
  });
});
