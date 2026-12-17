"use server";

import { z } from "zod";
import { getShopperId } from "@/lib/session";
import { getRankedCards, type ListingCard } from "@/modules/storefront/listing";
import { parseListingQuery } from "@/modules/storefront/listing-query";
import { viewerKey } from "@/modules/tryon/service";

const input = z.object({ viewer: z.string().length(64), codes: z.array(z.string().max(80)).max(9), params: z.string().max(4000) });

/**
 * The cards for the picks of a reference picture, under the filters in the
 * address. No AI call and nothing from the allowance. Visibility is read again,
 * so a piece withdrawn since the search is not returned.
 */
export async function visualCards(raw: unknown): Promise<{ kind: "cards"; cards: ListingCard[] } | { kind: "expired" }> {
  const parsed = input.safeParse(raw);
  const customerId = await getShopperId();
  if (!parsed.success || !customerId || parsed.data.viewer !== viewerKey(customerId)) return { kind: "expired" };
  const params = new URLSearchParams(parsed.data.params);
  const query = parseListingQuery(Object.fromEntries([...new Set(params.keys())].map((k) => [k, params.getAll(k)])));
  return { kind: "cards", cards: await getRankedCards(parsed.data.codes, query) };
}
