import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { getShopperId } from "@/lib/session";
import { getMemberState } from "@/modules/loyalty/service";
import { audienceReason, type Viewer } from "@/modules/offers/rules";

const GUEST: Viewer = { signedIn: false, tier: null };

/** Who is looking, for audiences and member-only records. Outside a request it is a guest. */
export const getViewer = cache(async (): Promise<Viewer> => {
  let customerId: string | null = null;
  try {
    customerId = await getShopperId();
  } catch {
    return GUEST;
  }
  if (!customerId) return GUEST;
  const member = await getMemberState(getDb(), customerId, new Date());
  return { signedIn: true, tier: member?.tier ?? null };
});

type CampaignFacts = { paused: boolean; deletedAt: Date | null; startsAt: Date; endsAt: Date | null; audience: "EVERYONE" | "SIGNED_IN" | "MEMBERS"; minTier: Viewer["tier"] };

export const isRunning = (c: Pick<CampaignFacts, "paused" | "deletedAt" | "startsAt" | "endsAt">, now: Date) =>
  !c.paused && !c.deletedAt && c.startsAt <= now && (!c.endsAt || c.endsAt > now);

/**
 * The content this visitor must not be shown because of the campaign it belongs
 * to, as "kind:id". Content that is in no campaign is never in the set.
 */
export async function hiddenContent(viewer?: Viewer): Promise<ReadonlySet<string>> {
  const rows = await getDb().placement.findMany({
    where: { campaignId: { not: null }, targetRef: { not: "" } },
    select: { targetType: true, targetRef: true, campaign: { select: { paused: true, deletedAt: true, startsAt: true, endsAt: true, audience: true, minTier: true } } },
  });
  if (rows.length === 0) return new Set();
  const who = viewer ?? (await getViewer());
  const now = new Date();
  return new Set(
    rows
      .filter((r) => r.campaign && (!isRunning(r.campaign, now) || audienceReason(r.campaign.audience, r.campaign.minTier, who) !== null))
      .map((r) => `${r.targetType}:${r.targetRef}`),
  );
}

/** The running campaign each piece of content belongs to, as "kind:id" to campaign id, so views and clicks can be counted for it. */
export async function campaignOfContent(): Promise<ReadonlyMap<string, string>> {
  const rows = await getDb().placement.findMany({
    where: { campaignId: { not: null }, targetRef: { not: "" } },
    select: { targetType: true, targetRef: true, campaignId: true, campaign: { select: { paused: true, deletedAt: true, startsAt: true, endsAt: true } } },
  });
  const now = new Date();
  return new Map(rows.filter((r) => r.campaignId && r.campaign && isRunning(r.campaign, now)).map((r) => [`${r.targetType}:${r.targetRef}`, r.campaignId!]));
}
