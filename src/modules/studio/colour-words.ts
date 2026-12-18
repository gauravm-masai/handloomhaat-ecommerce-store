import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { type Generate } from "@/modules/ai/gemini";
import { aiAvailable, generateFor } from "@/modules/ai/gateway";
import { hasAiConsent } from "@/modules/ai/consent";
import { release, remainingToday, reserve, settle } from "@/modules/ai/quota";
import { cleanPhrase, parseColourReply, wordsPrompt } from "./colour-rules";

export const colourWordsInput = z.object({
  /** What the shopper typed, such as "deep emerald green". */
  words: z.string().trim().min(2).max(120),
  /** One per click. A retry reuses it, so it takes one message, not two. */
  requestKey: z.uuid(),
});

export type ColourWordsResult =
  | { kind: "colour"; shade: string; left: number; limit: number }
  /** The words did not describe a colour. The message is given back. */
  | { kind: "none"; left: number; limit: number }
  | { kind: "limit"; limit: number }
  | { kind: "signin" | "aiConsent" | "invalid" | "duplicate" | "unavailable" };

type Deps = { generate?: Generate; now?: Date };

async function allowed(customerId: string | null): Promise<"signin" | "aiConsent" | null> {
  if (!customerId) return "signin";
  const row = await getDb().customer.findUnique({ where: { id: customerId }, select: { status: true } });
  if (row?.status !== "ACTIVE") return "signin";
  return (await hasAiConsent(customerId)) ? null : "aiConsent";
}

/**
 * Turns the shopper's words into one "#rrggbb" colour. Only the words go to the AI:
 * no name, account or order. It takes one message from the shared daily allowance of 20,
 * and the message is given back when no colour comes out. Nothing is saved.
 */
export async function colourFromWords(customerId: string | null, raw: unknown, deps: Deps = {}): Promise<ColourWordsResult> {
  const { generate = generateFor("colour_words"), now = new Date() } = deps;
  const refused = await allowed(customerId);
  if (refused) return { kind: refused };
  const id = customerId!;
  const parsed = colourWordsInput.safeParse(raw);
  if (!parsed.success) return { kind: "invalid" };
  const phrase = cleanPhrase(parsed.data.words);
  if (phrase.length < 2) return { kind: "invalid" };

  if (!(await aiAvailable("colour_words"))) return { kind: "unavailable" };
  const key = `words:${parsed.data.requestKey}`;
  const used = await getDb().aiUsage.findUnique({ where: { customerId_requestKey: { customerId: id, requestKey: key } }, select: { status: true } });
  if (used && used.status !== "RELEASED") return { kind: "duplicate" };
  const slot = await reserve(id, key, now);
  if (!slot.ok) return { kind: "limit", limit: slot.limit };
  try {
    const reply = await generate({ system: wordsPrompt(), turns: [{ role: "user", text: JSON.stringify({ words: phrase }) }] });
    const late = await allowed(id);
    if (late) {
      await release(id, key);
      return { kind: late };
    }
    const shade = parseColourReply(reply);
    if (!shade) {
      await release(id, key);
      return { kind: "none", ...(await remainingToday(id, now)) };
    }
    await settle(id, key);
    return { kind: "colour", shade, ...(await remainingToday(id, now)) };
  } catch {
    await release(id, key);
    return { kind: "unavailable" };
  }
}
