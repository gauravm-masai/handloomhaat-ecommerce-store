// The rules of stories, heritage and the lookbook that need no database and no
// React, so the server and the tests use exactly the same code.

export const STORY_KINDS = ["MAKER", "TECHNIQUE", "OCCASION"] as const;
export type StoryKindName = (typeof STORY_KINDS)[number];

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const MAX_TEXT = 100;

/** The story filter from the address. Anything unknown means "all". */
export function parseStoryKind(raw: Raw): StoryKindName | null {
  const value = first(raw.kind)?.toUpperCase();
  return STORY_KINDS.find((k) => k === value) ?? null;
}

/** An item is public only when it is published and today is inside its window. Draft and paused never show. */
export function isLive(item: { status: "DRAFT" | "PUBLISHED" | "PAUSED"; startsAt: Date | null; endsAt: Date | null }, now: Date): boolean {
  if (item.status !== "PUBLISHED") return false;
  if (item.startsAt && item.startsAt > now) return false;
  if (item.endsAt && item.endsAt <= now) return false;
  return true;
}

// ───────────── Heritage search ─────────────

export type HeritageQuery = { q: string; state: string | null };

export function parseHeritageQuery(raw: Raw): HeritageQuery {
  const text = (key: string) => (first(raw[key]) ?? "").trim().slice(0, MAX_TEXT);
  return { q: text("q"), state: text("state") || null };
}

export const hasHeritageFilters = (query: HeritageQuery) => query.q !== "" || query.state !== null;

/** What the heritage search looks at for one craft. */
export type HeritageFacts = { name: string; states: string[]; towns: string[]; regions: string[]; techniques: string[]; makers: string[] };

/** Every word must appear somewhere (any case); the state is an exact choice. They combine with AND. */
export function matchesHeritage(facts: HeritageFacts, query: HeritageQuery): boolean {
  if (query.state && !facts.states.includes(query.state)) return false;
  const words = query.q.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = [facts.name, ...facts.states, ...facts.towns, ...facts.regions, ...facts.techniques, ...facts.makers].join(" ").toLowerCase();
  return words.every((w) => haystack.includes(w));
}

// ───────────── Lookbook selection ─────────────

/** One size of a piece. A piece with no sizes has exactly one entry with an empty size. */
export type PieceVariant = { sku: string; size: string; pricePaise: number };
export type PieceChoice = { code: string; optional: boolean; variants: PieceVariant[] };
export type Pick = { code: string; sku: string | null };

const sized = (piece: PieceChoice) => piece.variants.some((v) => v.size !== "");

/**
 * Reads the shopper's choices from the address: `pick=CODE` or `pick=CODE:SKU`,
 * repeated. Without any `pick`, every piece starts selected. Unknown codes and
 * skus are ignored, so a hand-edited address cannot select something not in the look.
 */
export function parsePicks(raw: Raw, pieces: PieceChoice[]): Map<string, { on: boolean; sku: string }> {
  const given = raw.pick === undefined ? null : (Array.isArray(raw.pick) ? raw.pick : [raw.pick]).slice(0, 20);
  const chosen = new Map<string, string>();
  for (const entry of given ?? []) {
    const at = entry.indexOf(":");
    chosen.set(at < 0 ? entry : entry.slice(0, at), at < 0 ? "" : entry.slice(at + 1));
  }
  return new Map(
    pieces.map((p) => {
      const sku = chosen.get(p.code) ?? "";
      const valid = p.variants.some((v) => v.sku === sku && v.size !== "") ? sku : "";
      return [p.code, { on: given === null || !p.optional || chosen.has(p.code), sku: valid }];
    }),
  );
}

export type PickProblem = { reason: "empty" } | { reason: "size"; code: string } | { reason: "invalid" };

export type Resolved = { code: string; sku: string; pricePaise: number };

/**
 * Checks the choices against the look and returns what to add. Every problem is
 * found before anything is added: a missing size, a piece that is not in the look,
 * a required piece left out, or nothing chosen. The price comes from the look, never the browser.
 */
export function resolvePicks(pieces: PieceChoice[], picks: Pick[]): { ok: true; lines: Resolved[] } | ({ ok: false } & PickProblem) {
  if (picks.length === 0) return { ok: false, reason: "empty" };
  const byCode = new Map(pieces.map((p) => [p.code, p]));
  const seen = new Set<string>();
  const lines: Resolved[] = [];
  for (const pick of picks) {
    const piece = byCode.get(pick.code);
    if (!piece || seen.has(pick.code)) return { ok: false, reason: "invalid" };
    seen.add(pick.code);
    if (sized(piece)) {
      const variant = piece.variants.find((v) => v.sku === pick.sku && v.size !== "");
      if (!variant) return { ok: false, reason: pick.sku ? "invalid" : "size", code: pick.code } as { ok: false } & PickProblem;
      lines.push({ code: piece.code, sku: variant.sku, pricePaise: variant.pricePaise });
    } else {
      const variant = piece.variants[0];
      if (!variant) return { ok: false, reason: "invalid" };
      lines.push({ code: piece.code, sku: variant.sku, pricePaise: variant.pricePaise });
    }
  }
  if (pieces.some((p) => !p.optional && !seen.has(p.code))) return { ok: false, reason: "invalid" };
  return { ok: true, lines };
}

export const subtotalPaise = (lines: { pricePaise: number }[]) => lines.reduce((sum, l) => sum + l.pricePaise, 0);

/** The address that brings a shopper back to the same look with the same choices, after signing in. */
export function pickHref(path: string, selections: { code: string; sku: string }[]): string {
  const params = selections.map((s) => `pick=${encodeURIComponent(s.sku ? `${s.code}:${s.sku}` : s.code)}`);
  return params.length ? `${path}?${params.join("&")}` : path;
}
