import "server-only";
import { getDb } from "@/lib/db";
import { isRunning } from "@/modules/marketing/visibility";
import { eventKey, type CampaignEventKind } from "./campaign-rules";

/**
 * Writes one view or click for a campaign that is running now. A repeat from the same
 * visitor within a minute, a campaign that is not running and a failure are all ignored:
 * counting must never get in the way of shopping.
 */
export async function recordCampaignEvent(visitorId: string, campaignId: string, kind: CampaignEventKind, now: Date = new Date()) {
  try {
    const db = getDb();
    const campaign = await db.campaign.findUnique({ where: { id: campaignId }, select: { paused: true, deletedAt: true, startsAt: true, endsAt: true } });
    if (!campaign || !isRunning(campaign, now)) return;
    await db.campaignEvent.createMany({ data: [{ eventKey: eventKey(visitorId, campaignId, kind, now), visitorId, campaignId, kind, occurredAt: now }], skipDuplicates: true });
  } catch {
    console.error(`campaign ${kind} was not recorded`);
  }
}
