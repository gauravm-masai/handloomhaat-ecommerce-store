// Who may use an offer, and when (PRD-05 J02, J03). Pure: the caller supplies
// the facts it read from the database and the clock.

import { tierRank, type Tier } from "@/modules/loyalty/rules";
import type { CodeRejection } from "@/modules/pricing/benefits";

export type OfferFacts = {
  active: boolean;
  startsAt: Date;
  endsAt: Date;
  audience: "EVERYONE" | "SIGNED_IN" | "MEMBERS";
  minTier: Tier | null;
  totalLimit: number | null;
  perCustomerLimit: number | null;
  /** The campaign the offer belongs to. Deactivating or deleting it suspends the offer, and its audience applies too. */
  campaign: { paused: boolean; startsAt: Date; endsAt: Date | null; deletedAt?: Date | null; audience?: "EVERYONE" | "SIGNED_IN" | "MEMBERS"; minTier?: Tier | null } | null;
};

export type Viewer = {
  signedIn: boolean;
  /** The member's tier, or null for a guest or a shopper who has not joined. */
  tier: Tier | null;
};

export type UsageFacts = { usedTotal: number; usedByCustomer: number };

/** Why this viewer is outside an audience, or null when inside it. */
export function audienceReason(audience: "EVERYONE" | "SIGNED_IN" | "MEMBERS", minTier: Tier | null, viewer: Viewer): "SIGN_IN" | "MEMBERS_ONLY" | "TIER" | null {
  if (audience !== "EVERYONE" && !viewer.signedIn) return "SIGN_IN";
  if (audience === "MEMBERS" && !viewer.tier) return "MEMBERS_ONLY";
  if (minTier && (!viewer.tier || tierRank(viewer.tier) < tierRank(minTier))) return viewer.tier ? "TIER" : "MEMBERS_ONLY";
  return null;
}

/**
 * Null when the viewer may use the offer now, otherwise the first reason it
 * cannot be used. A failed payment consumes no use, so only confirmed orders
 * are counted in the usage the caller passes in.
 */
export function unavailableReason(offer: OfferFacts, viewer: Viewer, usage: UsageFacts, now: Date): CodeRejection | null {
  if (!offer.active || offer.campaign?.paused || offer.campaign?.deletedAt) return "INVALID";
  const starts = Math.max(offer.startsAt.getTime(), offer.campaign?.startsAt.getTime() ?? 0);
  const ends = Math.min(offer.endsAt.getTime(), offer.campaign?.endsAt?.getTime() ?? Infinity);
  if (now.getTime() < starts) return "NOT_STARTED";
  if (now.getTime() >= ends) return "EXPIRED";
  if (offer.campaign) {
    const campaign = audienceReason(offer.campaign.audience ?? "EVERYONE", offer.campaign.minTier ?? null, viewer);
    if (campaign) return campaign;
  }
  if (offer.audience !== "EVERYONE" && !viewer.signedIn) return "SIGN_IN";
  if (offer.audience === "MEMBERS" && !viewer.tier) return "MEMBERS_ONLY";
  if (offer.minTier && (!viewer.tier || tierRank(viewer.tier) < tierRank(offer.minTier))) return viewer.tier ? "TIER" : "MEMBERS_ONLY";
  if (offer.totalLimit !== null && usage.usedTotal >= offer.totalLimit) return "EXHAUSTED";
  if (offer.perCustomerLimit !== null && usage.usedByCustomer >= offer.perCustomerLimit) return "USED";
  return null;
}

/** Codes are typed by people: trim, upper-case and drop inner spaces. */
export const normaliseCode = (raw: string): string => raw.replace(/\s+/g, "").toUpperCase();
