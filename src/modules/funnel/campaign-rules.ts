// How campaign views and clicks are keyed and measured. Pure, so it is tested without a database.

export type CampaignEventKind = "VIEW" | "CLICK";

/** One row a minute for the same visitor, campaign and kind, however often it happens. */
export const eventKey = (visitorId: string, campaignId: string, kind: CampaignEventKind, at: Date) =>
  `${visitorId}:${campaignId}:${kind}:${Math.floor(at.getTime() / 60_000)}`;

/** Clicks as a share of views, to one decimal place. Null when nothing was viewed, so no rate is made up. */
export function clickThrough(views: number, clicks: number): number | null {
  if (views <= 0) return null;
  return Math.round((Math.min(clicks, views) / views) * 1000) / 10;
}
