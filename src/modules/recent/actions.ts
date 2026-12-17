"use server";

import { z } from "zod";
import { getVisitKey } from "@/lib/session";
import { getCardsByIds, type RecentCard } from "@/modules/storefront/listing";
import { RECENT_LIMIT } from "./history";

const input = z.array(z.uuid()).max(RECENT_LIMIT);

/**
 * Today's details for the IDs the tab is holding. Reads only. What may be shown is
 * decided here from the session, and `owner` lets the tab notice that its visit ended.
 */
export async function hydrateRecent(raw: unknown): Promise<{ owner: string; cards: RecentCard[] }> {
  const ids = input.parse(raw);
  const [owner, cards] = await Promise.all([getVisitKey(), getCardsByIds(ids)]);
  return { owner, cards };
}
