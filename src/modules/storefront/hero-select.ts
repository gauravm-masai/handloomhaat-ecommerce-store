// Chooses the hero slides. Pure, so the rules can be tested with fixed inputs.
//   - one slide per story, in the order Inspire, Discover, Connect
//   - a pinned slide beats the rest of its story
//   - otherwise a shuffle that changes every hour (India time), so a reload within the hour keeps the same set
//   - slides sharing a weave or a state are avoided while there is a choice
//   - a first visit opens on the fallback (brand) slide
//   - if no story has a valid slide, the fallback alone

export const STORY_ORDER = ["INSPIRE", "DISCOVER", "CONNECT"] as const;
export type Story = (typeof STORY_ORDER)[number];

export type HeroCandidate = {
  id: string;
  story: Story;
  pinned: boolean;
  fallback: boolean;
  paused: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
  /** Used only to keep the three slides from repeating one weave or state. */
  weave: string | null;
  state: string | null;
};

export function isLive(slide: HeroCandidate, now: Date): boolean {
  return !slide.paused && (!slide.startsAt || slide.startsAt <= now) && (!slide.endsAt || slide.endsAt > now);
}

/** Whole days since 1970 in India (UTC+5:30), so the set changes at local midnight. */
export function istDay(now: Date): number {
  return Math.floor((now.getTime() + 330 * 60_000) / 86_400_000);
}

/** Whole hours since 1970. The hero, and the line written over it, change when this number does. */
export function hourBucket(now: Date): number {
  return Math.floor(now.getTime() / 3_600_000);
}

/** A repeatable pseudo-random whole number for a seed: the same seed always gives the same number. */
export function scramble(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

/**
 * The brand lines for the slides of this hour: `count` different indexes into a
 * list of `size`, repeatable for the hour and shuffled again the next. Fewer than
 * `count` lines means some repeat.
 */
export function pickLines(size: number, count: number, now: Date): number[] {
  if (size <= 0) return [];
  const hour = hourBucket(now);
  const pool = Array.from({ length: size }, (_, i) => i);
  return Array.from({ length: count }, (_, slot) => {
    if (pool.length === 0) pool.push(...Array.from({ length: size }, (_, i) => i));
    return pool.splice(scramble(hour * 31 + slot + 7) % pool.length, 1)[0];
  });
}

export function selectHero(candidates: HeroCandidate[], now: Date, firstVisit: boolean): string[] {
  const live = candidates.filter((c) => isLive(c, now));
  const fallback = live.find((c) => c.fallback);
  const hour = hourBucket(now);
  const chosen: HeroCandidate[] = [];

  STORY_ORDER.forEach((story, slot) => {
    const pool = live.filter((c) => c.story === story && !c.fallback);
    if (pool.length === 0) return;
    const pinned = pool.filter((c) => c.pinned);
    const preferred = pinned.length > 0 ? pinned : pool;
    const fresh = preferred.filter(
      (c) => !chosen.some((o) => (c.weave && o.weave === c.weave) || (c.state && o.state === c.state)),
    );
    const options = (fresh.length > 0 ? fresh : preferred).sort((a, b) => a.id.localeCompare(b.id));
    chosen.push(options[scramble(hour * 17 + slot) % options.length]);
  });

  if (fallback && chosen.length === 0) return [fallback.id];
  // The brand slide stands in for the Inspire slide on a first visit, so there are still three.
  if (fallback && firstVisit) {
    return [fallback.id, ...chosen.filter((c) => c.story !== "INSPIRE").map((c) => c.id)];
  }
  return chosen.map((c) => c.id);
}
