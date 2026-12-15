// Chooses the hero slides. Pure, so the rules can be tested with fixed inputs.
//   - one slide per story, in the order Inspire, Discover, Connect
//   - a pinned slide beats the rest of its story
//   - otherwise a rotation that changes each day, so a reload keeps the same set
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

export function selectHero(candidates: HeroCandidate[], now: Date, firstVisit: boolean): string[] {
  const live = candidates.filter((c) => isLive(c, now));
  const fallback = live.find((c) => c.fallback);
  const day = istDay(now);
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
    chosen.push(options[(day + slot) % options.length]);
  });

  if (fallback && chosen.length === 0) return [fallback.id];
  // The brand slide stands in for the Inspire slide on a first visit, so there are still three.
  if (fallback && firstVisit) {
    return [fallback.id, ...chosen.filter((c) => c.story !== "INSPIRE").map((c) => c.id)];
  }
  return chosen.map((c) => c.id);
}
