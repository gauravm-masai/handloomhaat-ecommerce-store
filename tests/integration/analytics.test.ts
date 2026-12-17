// The Business Owner's figures against the development database. The fictional
// orders are dated 2019, where the store has nothing else, so totals are exact.
// Everything made here is removed.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { seedRoles } from "@/modules/access/setup";
import { getProduction } from "@/modules/analytics/artisans";
import { getProducts } from "@/modules/analytics/products";
import { getSales } from "@/modules/analytics/sales";
import { getFinanceReport } from "@/modules/analytics/finance";
import { getMarketingReport } from "@/modules/analytics/marketing";
import { getReport } from "@/modules/marketing/reports";
import { getMetric, getOverview } from "@/modules/analytics/service";
import { getSupportReport } from "@/modules/analytics/support";
import { purgeShopper } from "../support/db";
import { purgeStaff } from "../support/staff";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const marker = `analytics${Date.now()}`;
const query = { from: "2019-03-01", to: "2019-03-10" };
const at = (value: string) => new Date(`${value}+05:30`);
let owner = "";
let administrator = "";
let customerId = "";
let weaverId = "";
let marketer = "";
const made = { campaign: "", offers: [] as string[] };

async function staff(who: string, code: string) {
  const role = await db.role.findUniqueOrThrow({ where: { code }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: who, email: `${who}.${marker}@staff-test.invalid`, roles: { create: { roleId: role.id } } }, select: { id: true } });
  return user.id;
}

async function order(key: string, when: Date, paise: number, purpose: "PURCHASE" | "EXCHANGE" = "PURCHASE") {
  const amount = BigInt(paise);
  const attempt = await db.checkoutAttempt.create({
    data: { customerId, purpose, status: "CONFIRMED", cartVersion: 0n, quoteJson: {}, quoteHash: `${marker}-${key}`, createdAt: when },
    select: { id: true },
  });
  if (purpose === "PURCHASE") {
    await db.paymentAttempt.create({ data: { checkoutAttemptId: attempt.id, reference: `${marker}-${key}`, method: "UPI", amountPaise: amount, outcome: "SUCCESS", occurredAt: when } });
  }
  const made = await db.order.create({
    data: { customerId, checkoutAttemptId: attempt.id, status: "DELIVERED", confirmedAt: when, addressSnapshot: {}, policySnapshot: {}, promisedDate: when, totalPaise: amount },
    select: { id: true, orderNumber: true },
  });
  const invoiced = purpose === "PURCHASE" ? amount : 0n;
  await db.invoice.create({ data: { orderId: made.id, invoiceNumber: `${marker}-${key}`, snapshot: {}, taxPaise: 0n, totalPaise: invoiced, issuedAt: when } });
  return made.id;
}

beforeAll(async () => {
  await seedRoles(db);
  owner = await staff("owner", "business_owner");
  administrator = await staff("admin", "access_admin");
  customerId = (await db.customer.create({ data: { email: `${marker}@reports-test.invalid`, name: `Buyer ${marker}`, birthDate: new Date("1990-01-01") }, select: { id: true } })).id;

  const first = await order("a", at("2019-03-02T10:00"), 200_000);
  const second = await order("b", at("2019-03-10T23:30"), 400_000);
  const exchange = await order("c", at("2019-03-05T12:00"), 200_000, "EXCHANGE");
  // Two lines on the second order: the ₹1,000 one is cancelled after the period. The first used a ₹50 gift coupon.
  const variant = await db.variant.findFirstOrThrow({ where: { product: { weaverId: { not: null } } }, select: { id: true, productId: true, product: { select: { weaverId: true } } } });
  const line = (orderId: string, lineNumber: number, paise: bigint, couponPaise = 0n) =>
    db.orderItem.create({
      data: {
        orderId, lineNumber, productId: variant.productId, sourceVariantId: variant.id, weaverId: variant.product.weaverId!,
        productName: "Test saree", weaverName: "Test maker", weave: "Test", state: "Test", fabric: "Test",
        productSnapshot: { category: "Test category" }, configSnapshot: {}, unitAllocations: [], quantity: 1, unitPricePaise: paise, couponPaise, paidPaise: paise,
      },
      select: { id: true },
    });
  const one = await line(first, 1, 200_000n, 5_000n);
  const dropped = await line(second, 1, 100_000n);
  const two = await line(second, 2, 300_000n);
  const three = await line(exchange, 1, 200_000n);
  // Three made-to-order jobs: ready in time, finished only after the period, and not yet due.
  weaverId = variant.product.weaverId!;
  const job = (orderItemId: string, due: string, readyAt: string | null) =>
    db.productionJob.create({
      data: { orderItemId, weaverId, dueDate: new Date(due), createdAt: at("2019-03-05T13:00"), ...(readyAt ? { state: "READY" as const, readyAt: at(readyAt) } : {}) },
    });
  await job(one.id, "2019-03-09", "2019-03-08T10:00");
  await job(two.id, "2019-03-06", "2019-03-15T10:00");
  await job(three.id, "2019-03-20", null);
  const event = (orderId: string, type: string, eventKey: string, when: string) => db.orderEvent.create({ data: { orderId, type, eventKey, actorKind: "SYSTEM", occurredAt: at(when) } });
  await event(first, "DELIVERED", `${marker}-delivered`, "2019-03-04T10:00");
  await event(second, "ITEM_CANCELLED", `cancel:${dropped.id}`, "2019-03-12T09:00");
  // A failed try books and collects nothing.
  const failed = await db.checkoutAttempt.create({ data: { customerId, cartVersion: 1n, quoteJson: {}, quoteHash: `${marker}-f` }, select: { id: true } });
  await db.paymentAttempt.create({ data: { checkoutAttemptId: failed.id, reference: `${marker}-f`, method: "CARD", amountPaise: 900_000n, outcome: "FAILURE", occurredAt: at("2019-03-04T12:00") } });
  // ₹500 returned after the period.
  const refund = await db.refundRequest.create({ data: { orderId: first, businessKey: marker, status: "COMPLETED", amountPaise: 50_000n, reason: "Test", createdAt: at("2019-03-11T10:00") }, select: { id: true } });
  await db.refundAttempt.create({ data: { refundRequestId: refund.id, reference: `${marker}-r`, outcome: "SUCCESS", occurredAt: at("2019-03-12T10:00") } });
});

// Three more requests: waiting, declined, and approved but paid only in April. And one payment enquiry.
beforeAll(async () => {
  const orders = await db.order.findMany({ where: { customerId }, orderBy: { confirmedAt: "asc" }, select: { id: true } });
  const request = (key: string, status: "PENDING_REVIEW" | "DECLINED" | "COMPLETED", created: string, reviewed: string | null, paise: bigint) =>
    db.refundRequest.create({
      data: { orderId: orders[0].id, businessKey: `${marker}-${key}`, status, amountPaise: paise, reason: "Test", createdAt: at(created), reviewedAt: reviewed ? at(reviewed) : null },
      select: { id: true },
    });
  await request("waiting", "PENDING_REVIEW", "2019-03-06T10:00", null, 10_000n);
  await request("declined", "DECLINED", "2019-03-03T10:00", "2019-03-07T10:00", 20_000n);
  const slow = await request("slow", "COMPLETED", "2019-03-04T10:00", "2019-03-09T10:00", 30_000n);
  await db.refundAttempt.create({ data: { refundRequestId: slow.id, reference: `${marker}-slow`, outcome: "SUCCESS", occurredAt: at("2019-04-15T10:00") } });
  const ticket = await db.ticket.create({ data: { customerId, requestKey: marker, subject: "Test", createdAt: at("2019-03-05T10:00") }, select: { id: true } });
  await db.paymentQuestion.create({ data: { ticketId: ticket.id, orderId: orders[0].id, question: marker, askedById: owner, askedAt: at("2019-03-05T11:00") } });
});

// One campaign with two offers used on the same order, and that shopper's points.
beforeAll(async () => {
  marketer = await staff("marketer", "marketing_manager");
  const orders = await db.order.findMany({ where: { customerId }, orderBy: { confirmedAt: "asc" }, select: { id: true } });
  made.campaign = (await db.campaign.create({ data: { name: marker, startsAt: at("2019-01-01T00:00"), paused: true }, select: { id: true } })).id;
  for (const [i, paise] of [1_000n, 2_000n].entries()) {
    const offer = await db.offer.create({
      data: { campaignId: made.campaign, name: marker, type: "PERCENT", percentBps: 1000, startsAt: at("2019-01-01T00:00"), endsAt: at("2019-12-31T00:00"), active: false },
      select: { id: true },
    });
    made.offers.push(offer.id);
    await db.offerRedemption.create({ data: { offerId: offer.id, orderId: orders[0].id, customerId, discountPaise: paise, createdAt: at(`2019-03-02T1${i}:00`) } });
  }
  const member = await db.membership.create({ data: { customerId, joinedAt: at("2019-03-01T09:00") }, select: { id: true } });
  const entry = (kind: "EARN" | "REDEEM", points: number, when: string) =>
    db.pointsEntry.create({ data: { membershipId: member.id, eventKey: `${marker}-${kind}`, kind, points, createdAt: at(when) } });
  await entry("EARN", 40, "2019-03-05T10:00");
  await entry("REDEEM", -15, "2019-03-15T10:00");
});

// Three more tickets: answered by the AI agent, reopened and resolved by a person, and still waiting.
beforeAll(async () => {
  const note = (sequence: number, body: string, authorKind: "SYSTEM" | "STAFF" | "AI_AGENT", when: string) => ({ sequence, body, authorKind, kind: "STATUS_CHANGE" as const, createdAt: at(when) });
  const raise = (key: string, created: string, humanAssisted: boolean, messages: ReturnType<typeof note>[], ratings: [number, number][] = []) =>
    db.ticket.create({
      data: {
        customerId, requestKey: `${marker}-${key}`, subject: marker, humanAssisted, createdAt: at(created),
        messages: { create: messages },
        ratings: { create: ratings.map(([interaction, score]) => ({ customerId, interaction, score })) },
      },
    });
  await raise("ai", "2019-03-02T10:00", false, [note(1, "Resolved · Test", "AI_AGENT", "2019-03-02T12:00")], [[1, 5]]);
  await raise(
    "human", "2019-03-03T10:00", false,
    [note(1, "Resolved · Test", "STAFF", "2019-03-04T10:00"), note(2, "Reopened · returned to the human queue.", "SYSTEM", "2019-03-06T10:00"), note(3, "Resolved · Test", "STAFF", "2019-03-07T10:00")],
    [[1, 1], [2, 3]],
  );
  await raise("waiting", "2019-03-08T10:00", true, [note(1, "Resolved · Test", "STAFF", "2019-03-12T10:00")]);
});

afterAll(async () => {
  await purgeShopper(db, customerId);
  await db.offer.deleteMany({ where: { id: { in: made.offers } } });
  await db.campaign.deleteMany({ where: { id: made.campaign } });
  await db.customer.delete({ where: { id: customerId } });
  await purgeStaff(db, marker);
});

describe("business analytics", () => {
  it("reconciles the headline figures with their days", async () => {
    const report = await getOverview(owner, query);
    expect(report.totals).toMatchObject({ booked: 600_000, net: 600_000, orders: 3, aov: 200_000, refunds: 0 });
    expect(report.previousTotals).toMatchObject({ booked: 0, orders: 0, aov: null });
    expect(report.daily.reduce((sum, d) => sum + Number(d.values.booked), 0)).toBe(600_000);
    expect(report.mix).toEqual([{ label: "UPI", count: 2 }, { label: "Exchange", count: 1 }]);
    expect(JSON.stringify(report)).not.toContain(marker);
  });

  it("shows the later refund in its own period and leaves the booking alone", async () => {
    const later = await getMetric(owner, "refunds", { from: "2019-03-11", to: "2019-03-20" });
    expect(later.totals).toMatchObject({ refunds: 50_000, net: -50_000, booked: 0 });
    expect(later.previousTotals).toMatchObject({ booked: 600_000, refunds: 0 });
  });

  it("breaks sales down and counts a cancellation on the day it was made", async () => {
    const sales = await getSales(owner, query);
    expect(sales.methods).toEqual([{ label: "UPI", orders: 2, paise: 600_000 }, { label: "Exchange", orders: 1, paise: 0 }]);
    expect(sales.fulfilment.map((f) => f.count)).toEqual([2, 0, 0, 1, 0]);
    expect(sales.cancelled.orders).toBe(0);
    expect(sales.couponPaise).toBe(5_000);

    const later = await getSales(owner, { from: "2019-03-11", to: "2019-03-20" });
    expect(later.cancelled).toEqual({ orders: 1, whole: 0, part: 1, paise: 100_000 });
    expect(later.previousTotals.booked).toBe(600_000);
    await expect(getSales(administrator, query)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("ranks products from the lines as bought, leaving exchanges out", async () => {
    const report = await getProducts(owner, query);
    expect(report).toMatchObject({ units: 3, total: 1, merchandisePaise: 600_000, couponPaise: 5_000 });
    expect(report.rows).toMatchObject([{ name: "Test saree", maker: "Test maker", units: 3 }]);
    expect(report.options.category).toEqual([{ value: "Test category", label: "Test category" }]);
    expect((await getProducts(owner, { ...query, weave: "Other" })).total).toBe(0);
    await expect(getProducts(administrator, query)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("reports each weaver's jobs as they stood when the period closed", async () => {
    const report = await getProduction(owner, query);
    expect(report.totals).toEqual({ jobs: 3, ready: 1, overdue: 1, inProgress: 1 });
    expect(report.makers.find((m) => m.weaverId === weaverId)).toMatchObject({ jobs: 3, ready: 1, overdue: 1 });
    await expect(getProduction(administrator, query)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("reconciles receipts and refunds, and shows each request where it stood", async () => {
    const report = await getFinanceReport(owner, query);
    expect(report.receipts).toBe(600_000);
    expect(report.totals).toMatchObject({ net: 600_000, refunds: 0 });
    expect(report.methods.map((m) => [m.successful, m.failed, m.collectedPaise])).toEqual([[2, 0, 600_000], [0, 1, 0], [0, 0, 0]]);
    expect(report.states.map((s) => s.paise)).toEqual([0, 10_000, 30_000, 20_000, 0]);
    expect(report.enquiries).toEqual({ count: 1, paise: 200_000 });
    expect(JSON.stringify(report)).not.toContain(marker);

    const later = await getFinanceReport(owner, { from: "2019-03-11", to: "2019-03-20" });
    expect(later.states.map((s) => s.paise)).toEqual([0, 10_000, 30_000, 0, 50_000]);
    expect(later.totals).toMatchObject({ refunds: 50_000, net: -50_000 });
    await expect(getFinanceReport(administrator, query)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("counts an order once per campaign, reconciles points and matches the Marketing figures", async () => {
    const filter = { ...query, campaign: made.campaign };
    const report = await getMarketingReport(owner, filter);
    expect(report.byCampaign).toEqual([{ id: made.campaign, name: marker, orders: 1, discountPaise: 3_000, views: 0, clicks: 0, clickThroughPct: null }]);
    expect(report).toMatchObject({ orders: 1, discountPaise: 3_000, enrolments: 1, openingPoints: 0, closingPoints: 40 });
    expect(report.tiers.map((t) => t.count)).toEqual([1, 0, 0]);
    expect(await getMarketingReport(owner, { from: "2019-03-11", to: "2019-03-20" })).toMatchObject({ openingPoints: 40, closingPoints: 25, orders: 0 });

    const marketing = await getReport(marketer, filter);
    expect(marketing).toMatchObject({ discountPaise: 3_000, enrolments: 1, openingPoints: 0, closingPoints: 40, tiers: report.tiers, byCampaign: report.byCampaign });
    await expect(getMarketingReport(marketer, filter)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("reports tickets as they stood at the close, matching the overview", async () => {
    const report = await getSupportReport(owner, query);
    expect(report).toMatchObject({ opened: 4, resolved: 2, reopened: 1, outstanding: 2, handoffs: 2 });
    expect(report.ai).toEqual({ resolved: 1, medianHours: 2, averageRating: 5, ratings: 1 });
    expect(report.human).toEqual({ resolved: 1, medianHours: 96, averageRating: 3, ratings: 1 });
    expect((await getOverview(owner, query)).totals.tickets).toBe(2);
    expect(JSON.stringify(report)).not.toContain(marker);
    await expect(getSupportReport(administrator, query)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("refuses anyone without the report grant", async () => {
    await expect(getOverview(administrator, query)).rejects.toBeInstanceOf(AccessDenied);
    await expect(getMetric(administrator, "booked", query)).rejects.toBeInstanceOf(AccessDenied);
  });
});
