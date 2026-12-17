// The rules for reading the AI's answer to a reference picture, with no database
// and no AI. Only codes of products already offered to it, and only fixed words
// for what is alike, get through: none of the model's own prose is shown.
import { z } from "zod";

export const TRAITS = ["colour", "motif", "texture", "silhouette"] as const;
export type Trait = (typeof TRAITS)[number];
export type Match = { code: string; alike: Trait[] };

const MAX_MATCHES = 9;

const replySchema = z.object({
  picks: z.array(z.object({ code: z.string(), confidence: z.string(), alike: z.array(z.string()) })),
});

/** Null when the answer cannot be read. Low-confidence picks and unknown codes are dropped. */
export function parseMatches(text: string, known: ReadonlySet<string>): Match[] | null {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, ""));
  } catch {
    return null;
  }
  const parsed = replySchema.safeParse(json);
  if (!parsed.success) return null;
  const seen = new Set<string>();
  return parsed.data.picks
    .flatMap((p) => {
      if (!known.has(p.code) || seen.has(p.code) || !["high", "medium"].includes(p.confidence)) return [];
      const alike = TRAITS.filter((t) => p.alike.includes(t));
      if (alike.length === 0) return [];
      seen.add(p.code);
      return [{ code: p.code, alike }];
    })
    .slice(0, MAX_MATCHES);
}
