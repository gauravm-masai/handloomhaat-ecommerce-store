// Campaign views and clicks against the development database. Everything made here is removed.
import { existsSync } from "node:fs";
import { afterAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { programmeReport } from "@/modules/marketing/reports";
import { recordCampaignEvent } from "@/modules/funnel/campaign-events";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const db = getDb();
const visitor = crypto.randomUUID();
const other = crypto.randomUUID();
const made: string[] = [];
const campaign = async (data: { paused?: boolean; endsAt?: Date }) => {
  const row = await db.campaign.create({ data: { name: `events${Date.now()}${made.length}`, startsAt: new Date(Date.now() - 3_600_000), ...data }, select: { id: true } });
  made.push(row.id);
  return row.id;
};

afterAll(async () => {
  await db.campaignEvent.deleteMany({ where: { campaignId: { in: made } } });
  await db.campaign.deleteMany({ where: { id: { in: made } } });
});

describe("campaign views and clicks", () => {
  it("counts a running campaign, once a minute for the same visitor", async () => {
    const id = await campaign({});
    // Pinned just after a minute starts, so the repeat a second later is in the same minute.
    const now = new Date(Math.floor(Date.now() / 60_000) * 60_000 + 5_000);
    await recordCampaignEvent(visitor, id, "VIEW", now);
    await recordCampaignEvent(visitor, id, "VIEW", new Date(now.getTime() + 1_000));
    await recordCampaignEvent(other, id, "VIEW", now);
    await recordCampaignEvent(visitor, id, "CLICK", now);
    const counted = await db.campaignEvent.groupBy({ by: ["kind"], where: { campaignId: id }, _count: { _all: true } });
    expect(Object.fromEntries(counted.map((c) => [c.kind, c._count._all]))).toEqual({ VIEW: 2, CLICK: 1 });
  });

  it("ignores a paused or ended campaign and one that does not exist", async () => {
    const paused = await campaign({ paused: true });
    const ended = await campaign({ endsAt: new Date(Date.now() - 60_000) });
    await recordCampaignEvent(visitor, paused, "VIEW");
    await recordCampaignEvent(visitor, ended, "CLICK");
    await recordCampaignEvent(visitor, crypto.randomUUID(), "VIEW");
    expect(await db.campaignEvent.count({ where: { campaignId: { in: [paused, ended] } } })).toBe(0);
  });

  it("reports views, clicks and click-through for the dates", async () => {
    const id = await campaign({});
    const now = new Date();
    for (const v of [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]) await recordCampaignEvent(v, id, "VIEW", now);
    await recordCampaignEvent(crypto.randomUUID(), id, "CLICK", now);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
    const report = await programmeReport({ from: day, to: day, campaign: id }, now);
    expect(report.byCampaign).toEqual([expect.objectContaining({ id, views: 4, clicks: 1, clickThroughPct: 25 })]);
    expect(report).toMatchObject({ views: 4, clicks: 1 });
  });
});
