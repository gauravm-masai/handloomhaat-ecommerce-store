// The rules of "Recently viewed": one list of product IDs for one storefront
// visit, newest first. Pure, so the ordering and lifecycle can be tested alone.

/** A bound on what one visit holds, and so on what the server is asked to read. */
export const RECENT_LIMIT = 100;

/** `owner` is the visit it belongs to: "guest", or an opaque key for one sign-in. */
export type Visit = { owner: string; ids: string[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What was stored, or an empty list when it belongs to another visit or cannot be read. */
export function readVisit(raw: unknown, owner: string): Visit {
  if (raw && typeof raw === "object" && "owner" in raw && "ids" in raw && raw.owner === owner && Array.isArray(raw.ids)) {
    const ids = raw.ids.filter((id): id is string => typeof id === "string" && UUID.test(id));
    return { owner, ids: [...new Set(ids)].slice(0, RECENT_LIMIT) };
  }
  return { owner, ids: [] };
}

/** Opening a product moves it to the front; everything else keeps its order. */
export const viewed = (ids: string[], id: string): string[] => [id, ...ids.filter((x) => x !== id)].slice(0, RECENT_LIMIT);

export const without = (ids: string[], id: string): string[] => ids.filter((x) => x !== id);

/** Undo: back to where it was, unless it has been opened again since. */
export function putBack(ids: string[], id: string, at: number): string[] {
  if (ids.includes(id)) return ids;
  return [...ids.slice(0, at), id, ...ids.slice(at)].slice(0, RECENT_LIMIT);
}
