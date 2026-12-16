// Profile editing rules with no database, shared by the editor and the server.
import { z } from "zod";
import { newMakerSchema } from "./rules";

export const PORTFOLIO_LIMIT = 20;

export const profileSchema = newMakerSchema.omit({ id: true }).extend({
  /** The photos the editor knows about, in gallery order. */
  photos: z.array(z.object({ id: z.uuid(), altText: z.string().trim().min(1).max(300), caption: z.string().trim().max(300) })).max(PORTFOLIO_LIMIT),
  /** Only these are removed, so a photo the editor has not seen is never lost. */
  removed: z.array(z.uuid()).max(PORTFOLIO_LIMIT),
});

export const TEXT_FIELDS = ["name", "location", "state", "specialities", "story"] as const;
export type TextField = (typeof TEXT_FIELDS)[number];
export const PROFILE_LABELS: Record<TextField, string> = {
  name: "Full name",
  location: "Town or village",
  state: "State",
  specialities: "Crafts and techniques",
  story: "Maker story",
};

export type PhotoDraft = { id: string; altText: string; caption: string };
export type ProfileDraft = Record<TextField, string> & { photos: PhotoDraft[]; removed: string[] };

const ids = (photos: PhotoDraft[]) => photos.map((p) => p.id).join();

export function isChanged(baseline: ProfileDraft, mine: ProfileDraft): boolean {
  return mine.removed.length > 0 || TEXT_FIELDS.some((f) => baseline[f] !== mine[f]) || JSON.stringify(baseline.photos) !== JSON.stringify(mine.photos);
}

/** Fields that both this editor and someone else changed, to different things. */
export function clashes(baseline: ProfileDraft, mine: ProfileDraft, latest: ProfileDraft): TextField[] {
  return TEXT_FIELDS.filter((f) => mine[f] !== baseline[f] && latest[f] !== baseline[f] && mine[f] !== latest[f]);
}

/**
 * My unsaved changes laid over what is saved now: what I changed stays mine, and
 * everything I left alone takes the newer value.
 */
export function rebase(baseline: ProfileDraft, mine: ProfileDraft, latest: ProfileDraft): ProfileDraft {
  const text = Object.fromEntries(TEXT_FIELDS.map((f) => [f, mine[f] === baseline[f] ? latest[f] : mine[f]])) as Record<TextField, string>;
  const removed = mine.removed.filter((id) => latest.photos.some((p) => p.id === id));
  const before = new Map(baseline.photos.map((p) => [p.id, p]));
  const edited = new Map(mine.photos.map((p) => [p.id, p]));
  const merged = latest.photos
    .filter((p) => !removed.includes(p.id))
    .map((p) => {
      const me = edited.get(p.id);
      const was = before.get(p.id);
      if (!me || !was) return p;
      return { id: p.id, altText: me.altText === was.altText ? p.altText : me.altText, caption: me.caption === was.caption ? p.caption : me.caption };
    });
  // My order counts only if I moved something; a photo I never saw goes last.
  const kept = baseline.photos.filter((p) => !removed.includes(p.id));
  if (ids(mine.photos) !== ids(kept)) {
    const place = new Map(mine.photos.map((p, i) => [p.id, i]));
    merged.sort((a, b) => (place.get(a.id) ?? mine.photos.length) - (place.get(b.id) ?? mine.photos.length));
  }
  return { ...text, photos: merged, removed };
}
