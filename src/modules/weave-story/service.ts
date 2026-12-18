import "server-only";
import { getDb } from "@/lib/db";
import { type Generate } from "@/modules/ai/gemini";
import { generateFor } from "@/modules/ai/gateway";
import { checkStory, sourceKey, STORY_SYSTEM, storyPrompt } from "./rules";

/**
 * The saved story for a weave in a state, or null. Read by everyone, guests included.
 * A database problem only means no story: the product page never fails because of it.
 */
export async function getWeaveStory(weave: string | null, state: string | null): Promise<string | null> {
  if (!weave || !state) return null;
  try {
    const row = await getDb().weaveStory.findFirst({ where: { sourceKey: sourceKey(weave, state) }, orderBy: { revision: "desc" }, select: { body: true } });
    return row?.body ?? null;
  } catch {
    return null;
  }
}

export type MadeStory = "saved" | "exists" | "failed";

/**
 * Writes and saves one story if there is none yet for this weave and state. The AI sees
 * the weave, the state and the catalogue's own craft notes for that weave, nothing about
 * any shopper. A story that fails the checks is asked for once more, then given up.
 * Failure leaves the product pages as they are, without a story.
 */
export async function makeWeaveStory(weave: string, state: string, deps: { generate?: Generate } = {}): Promise<MadeStory> {
  const { generate = generateFor("weave_story") } = deps;
  const db = getDb();
  const key = sourceKey(weave, state);
  if (await db.weaveStory.findFirst({ where: { sourceKey: key }, select: { id: true } })) return "exists";

  const notes = await db.product.findFirst({
    where: { status: "PUBLISHED", weave, state, OR: [{ technique: { not: null } }, { materials: { not: null } }, { process: { not: null } }] },
    select: { technique: true, materials: true, process: true },
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const body = checkStory(await generate({ system: STORY_SYSTEM, turns: [{ role: "user", text: storyPrompt({ weave, state, ...notes }) }] }));
      if (!body) continue;
      await db.weaveStory.create({ data: { sourceKey: key, revision: 1, body } });
      return "saved";
    } catch (error) {
      // Saved by someone else meanwhile.
      if ((error as { code?: string }).code === "P2002") return "exists";
    }
  }
  return "failed";
}

/** Every weave and state on a published product, for the script. */
export async function weavesInUse(): Promise<{ weave: string; state: string }[]> {
  const rows = await getDb().product.groupBy({ by: ["weave", "state"], where: { status: "PUBLISHED", weave: { not: null }, state: { not: null } }, orderBy: [{ weave: "asc" }, { state: "asc" }] });
  return rows.flatMap((r) => (r.weave && r.state ? [{ weave: r.weave, state: r.state }] : []));
}
