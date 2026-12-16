// Marketing and loyalty against the development database. It makes its own fictional
// staff, shopper, offer, campaign and article, and removes them. It only reads the
// live programme settings.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeShopper } from "../support/db";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { joinMembership } from "@/modules/loyalty/service";
import { createCampaign, listCampaigns, stopCampaign } from "@/modules/marketing/campaigns";
import { listContent, publishContent, saveDraft, withdrawContent } from "@/modules/marketing/content";
import { adjustPoints, listMembers, memberStatement } from "@/modules/marketing/members";
import { saveOffer, testCheckout } from "@/modules/marketing/offers";
import { getRules, saveRules } from "@/modules/marketing/program";
import { getReport } from "@/modules/marketing/reports";
import { hiddenContent } from "@/modules/marketing/visibility";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
const marker = `marketing${stamp}`;
const code = `T${stamp}`;
let marketing = "";
let catalog = "";
let shopper = "";
let products: string[] = [];
const offers: string[] = [];
const campaigns: string[] = [];
const contentKeys: string[] = [];
const made: string[] = [];

async function actor(name: string, roleCode: string) {
  const user = await db.staffUser.create({ data: { name, email: `${name}.${marker}@staff-test.invalid` }, select: { id: true } });
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
  return user.id;
}

const offer = (over: object = {}) => ({
  name: `Test ${stamp}`, code, campaignId: null, type: "PERCENT", value: 10, productIds: [products[0]], collectionIds: [], audience: "EVERYONE",
  minSpend: 0, cap: 0, startsAt: "2026-01-01T00:00", endsAt: "2030-01-01T00:00", totalLimit: 0, perCustomerLimit: 0, publish: true, ...over,
});

beforeAll(async () => {
  await seedRoles(db);
  marketing = await actor("marketing", ROLE_CODES.marketing);
  catalog = await actor("catalog", ROLE_CODES.catalog);
  shopper = (await db.customer.create({ data: { email: `${marker}@rewards-test.invalid`, name: `Member ${stamp}`, birthDate: new Date("1990-01-01") }, select: { id: true } })).id;
  await joinMembership(shopper);
  products = (await db.product.findMany({ where: { status: "PUBLISHED", memberOnly: false }, orderBy: { code: "asc" }, take: 2, select: { id: true } })).map((p) => p.id);
});

afterAll(async () => {
  for (const key of contentKeys) {
    const ref = key.split(":")[1];
    await db.placement.deleteMany({ where: { targetType: "article", targetRef: ref } });
    await db.contentPage.deleteMany({ where: { slug: key } });
    if (!ref.startsWith("new-")) await db.story.deleteMany({ where: { id: ref } });
  }
  await db.offer.deleteMany({ where: { id: { in: offers } } });
  await db.mailMessage.deleteMany({ where: { OR: campaigns.map((id) => ({ eventKey: { startsWith: `campaign:${id}:` } })) } });
  await db.campaign.deleteMany({ where: { id: { in: campaigns } } });
  await purgeShopper(db, shopper);
  await db.customer.delete({ where: { id: shopper } });
  await purgeStaff(db, marker);
});

describe("marketing and loyalty", () => {
  it("refuses a role without the grant", async () => {
    await expect(listCampaigns(catalog)).rejects.toBeInstanceOf(AccessDenied);
    await expect(listMembers(catalog, { search: "", tier: "", page: 1 })).rejects.toBeInstanceOf(AccessDenied);
    await expect(saveOffer(catalog, null, 0, offer())).rejects.toBeInstanceOf(AccessDenied);
    await expect(getReport(catalog, {})).rejects.toBeInstanceOf(AccessDenied);
  });

  it("saves an offer, rejects a duplicate active code and prices a mixed bag", async () => {
    const saved = await saveOffer(marketing, null, 0, offer());
    if (!saved.ok) throw new Error(saved.problem);
    offers.push(saved.id);
    expect(await saveOffer(marketing, null, 0, offer())).toEqual({ ok: false, problem: "code" });
    expect(await saveOffer(marketing, null, 0, offer({ code: "", value: 101 }))).toEqual({ ok: false, problem: "offer" });
    expect(await saveOffer(marketing, saved.id, 99, offer())).toEqual({ ok: false, problem: "changed" });

    const result = await testCheckout(marketing, {
      persona: "gold", code, lines: [{ productId: products[0], rupees: 5000 }, { productId: products[1], rupees: 3000 }], points: 200, available: 400, fees: 0, previousUses: 0,
    });
    expect(result).toMatchObject({ pointsUsed: 200, totalPaise: 730_000 });
  });

  it("goes live on creation, respects the audience and stops on deactivation", async () => {
    const draft = { kind: "article", title: `Test article ${stamp}`, standfirst: "A test.", heading: "Test", bodyOne: "One.", bodyTwo: "Two.", storyKind: "TECHNIQUE", productId: products[0], position: 99, campaignId: null };
    const saved = await saveDraft(marketing, null, "", draft);
    if (!saved.ok) throw new Error(saved.problem);
    contentKeys.push(saved.key);
    // A draft is not public.
    expect(await db.story.findFirst({ where: { title: draft.title } })).toBeNull();

    const token = async (key: string) => (await listContent(marketing)).items.find((i) => i.key === key)!.token;
    const published = await publishContent(marketing, saved.key, await token(saved.key), draft);
    if (!published.ok) throw new Error(published.problem);
    contentKeys.push(published.key);
    const storyId = published.key.split(":")[1];
    expect((await db.story.findUniqueOrThrow({ where: { id: storyId } })).status).toBe("PUBLISHED");

    // Editing as a draft leaves the public article alone.
    await saveDraft(marketing, published.key, await token(published.key), { ...draft, title: `${draft.title} edited` });
    expect((await db.story.findUniqueOrThrow({ where: { id: storyId } })).title).toBe(draft.title);
    expect(await publishContent(marketing, published.key, "old", draft)).toEqual({ ok: false, problem: "changed" });

    const id = randomUUID();
    campaigns.push(id);
    const input = { id, name: `Test campaign ${stamp}`, audience: "MEMBERS", placements: [published.key], offerIds: offers };
    expect(await createCampaign(marketing, input)).toEqual({ ok: true });
    expect(await createCampaign(marketing, input)).toEqual({ ok: true });
    expect(await db.campaign.count({ where: { name: input.name } })).toBe(1);
    expect((await hiddenContent({ signedIn: false, tier: null })).has(published.key)).toBe(true);
    expect((await hiddenContent({ signedIn: true, tier: "SILVER" })).has(published.key)).toBe(false);

    expect(await stopCampaign(marketing, id, false)).toEqual({ ok: true });
    expect(await stopCampaign(marketing, id, false)).toEqual({ ok: false, problem: "state" });
    expect((await hiddenContent({ signedIn: true, tier: "PLATINUM" })).has(published.key)).toBe(true);
    expect(await stopCampaign(marketing, id, true)).toEqual({ ok: true });
    expect((await listCampaigns(marketing)).rows.some((c) => c.id === id)).toBe(false);
    // Deleting never turns campaign content into independent content.
    expect((await hiddenContent({ signedIn: true, tier: "PLATINUM" })).has(published.key)).toBe(true);

    expect((await withdrawContent(marketing, published.key, await token(published.key))).ok).toBe(true);
    expect((await db.story.findUniqueOrThrow({ where: { id: storyId } })).status).toBe("PAUSED");
  });

  it("publishes and withdraws a banner, a lookbook and a featured collection", async () => {
    const token = async (key: string) => (await listContent(marketing)).items.find((i) => i.key === key)!.token;
    const slide = await db.heroSlide.findFirstOrThrow({ where: { productId: { not: null } }, select: { mediaId: true, productId: true } });
    const other = await db.product.findFirstOrThrow({ where: { status: "PUBLISHED", memberOnly: false, id: { not: slide.productId! } }, select: { id: true } });
    const collection = await db.collection.create({ data: { name: `Test edit ${stamp}`, slug: `test-edit-${stamp}`, products: { create: { productId: products[0] } } }, select: { id: true } });
    const banner = { kind: "banner", title: `Test banner ${stamp}`, body: "A test.", story: "INSPIRE", linkLabel: "Shop", destination: "product", target: slide.productId, mediaId: slide.mediaId, pinned: false, campaignId: null };
    const forms = [
      banner,
      { kind: "lookbook", title: `Test look ${stamp}`, occasion: "Test", styling: "A test.", pieces: [{ productId: products[0], optional: false }], position: 99, campaignId: null },
      { kind: "collection", title: `Test featured ${stamp}`, body: "A test.", collectionId: collection.id, position: 99, campaignId: null },
    ];
    try {
      // A picture of one product cannot head a banner for another.
      expect(await publishContent(marketing, null, "", { ...banner, target: other.id })).toEqual({ ok: false, problem: "artwork" });
      for (const form of forms) {
        const published = await publishContent(marketing, null, "", form);
        if (!published.ok) throw new Error(`${form.kind}: ${published.problem}`);
        made.push(published.key);
        const find = async () => (await listContent(marketing)).items.find((i) => i.key === published.key)!;
        expect((await find()).status).toBe("Published");
        expect((await publishContent(marketing, published.key, await token(published.key), form)).ok).toBe(true);
        expect((await withdrawContent(marketing, published.key, await token(published.key))).ok).toBe(true);
        expect((await find()).status).toBe("Withdrawn");
      }
    } finally {
      for (const key of made) {
        const [kind, ref] = key.split(":");
        await db.placement.deleteMany({ where: { targetType: kind, targetRef: ref } });
        await db.contentPage.deleteMany({ where: { slug: key } });
        if (kind === "banner") await db.heroSlide.deleteMany({ where: { id: ref } });
        if (kind === "lookbook") await db.look.deleteMany({ where: { id: ref } });
      }
      await db.collection.deleteMany({ where: { id: collection.id } });
    }
  });

  it("records adjustments once and never overdraws", async () => {
    const membershipId = (await db.membership.findUniqueOrThrow({ where: { customerId: shopper } })).id;
    const credit = { requestId: randomUUID(), membershipId, op: "credit", points: 100, reason: "Goodwill", expectedBalance: 0 };
    expect(await adjustPoints(marketing, credit)).toEqual({ ok: true });
    expect(await adjustPoints(marketing, credit)).toEqual({ ok: false, problem: "duplicate" });
    const debit = { ...credit, requestId: randomUUID(), op: "debit", points: 101, expectedBalance: 100 };
    expect(await adjustPoints(marketing, debit)).toEqual({ ok: false, problem: "overdraft" });
    expect(await adjustPoints(marketing, { ...debit, points: 40, expectedBalance: 0 })).toEqual({ ok: false, problem: "stale" });
    expect(await adjustPoints(marketing, { ...debit, points: 40 })).toEqual({ ok: true });
    expect(await adjustPoints(marketing, { ...debit, requestId: randomUUID(), reason: " " })).toEqual({ ok: false, problem: "adjust" });
    const statement = await memberStatement(marketing, membershipId);
    expect(statement?.balance).toBe(60);
    expect(statement?.entries.map((e) => e.points)).toEqual([-40, 100]);
  });

  it("refuses a rule change without a summary or against old values, and reports from real rows", async () => {
    const rules = await getRules(marketing);
    expect(await saveRules(marketing, rules, rules, "")).toEqual({ ok: false, problem: "summary" });
    expect(await saveRules(marketing, rules, { ...rules, reminderDays: rules.reminderDays + 1 }, "x")).toEqual({ ok: false, problem: "changed" });
    expect(await saveRules(marketing, { ...rules, goldSpend: rules.platinumSpend }, rules, "x")).toEqual({ ok: false, problem: "rules" });
    const report = await getReport(marketing, {});
    expect(report.invalid).toBe(false);
    expect(report.closingPoints - report.openingPoints).toBe(report.activity.reduce((s, a) => s + a.points, 0));
  });
});
