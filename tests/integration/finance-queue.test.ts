// The Finance Manager's read side against the development database: who may read,
// the queue's search and counts, one refund case and the invoice behind it. It
// makes its own shopper, order and staff, and removes them.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { seedRoles } from "@/modules/access/setup";
import { addLine } from "@/modules/cart/service";
import { confirmCheckout, reviewCheckout } from "@/modules/checkout/service";
import { answerRefundQuestion, approveRefund, askRefundQuestion, declineRefund, listRefundQuestions, recordPayoutResult } from "@/modules/finance/decide";
import { getFinanceSettings, saveFinanceSettings } from "@/modules/finance/settings";
import { getFinanceInvoice, listInvoices, listPaymentAttempts } from "@/modules/finance/records";
import { getRefundCase, listRefundQueue } from "@/modules/finance/refunds";
import { cancelLines } from "@/modules/returns/cancel";
import { prepareWaitingRefund } from "@/modules/finance/prepare";
import { purgeShopper } from "../support/db";
import { purgeStaff } from "../support/staff";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
const marker = `financetest${stamp}`;
const name = `Meera ${marker}`;
const reference = `${marker}-ok`;
let customerId = "";
let orderId = "";
let manager = "";
let executive = "";
let weaverId = "";
let categoryId = "";
let productId = "";

const address = { recipientName: "Meera Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };

const staff = async (roleCode: string) => {
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  return (await db.staffUser.create({ data: { name: roleCode, email: `${roleCode}.${marker}@staff-test.invalid`, roles: { create: { roleId: role.id } } }, select: { id: true } })).id;
};

beforeAll(async () => {
  await seedRoles(db);
  [manager, executive] = await Promise.all([staff("finance_manager"), staff("human_support")]);
  customerId = (await db.customer.create({ data: { email: `${marker}@finance-test.invalid`, name, birthDate: new Date("1990-01-01") }, select: { id: true } })).id;
  weaverId = (await db.weaver.create({ data: { code: `FT-${stamp}`, slug: `finance-test-${stamp}`, name: "Test Weaver", location: "Test", state: "Tamil Nadu", specialities: [], story: "Fictional test weaver." }, select: { id: true } })).id;
  categoryId = (await db.category.create({ data: { slug: `finance-test-${stamp}`, name: "Finance test" }, select: { id: true } })).id;
  const product = await db.product.create({
    data: {
      code: `FT-${stamp}`, slug: `finance-${stamp}`, name: "Finance test saree", status: "PUBLISHED", publishedAt: new Date(), weaverId, categoryId,
      weave: "Kanjeevaram", state: "Tamil Nadu", fabric: "Silk", variants: { create: { sku: `FT-${stamp}-SKU`, pricePaise: 500_000n } },
    },
    select: { id: true, slug: true, variants: { select: { sku: true } } },
  });
  productId = product.id;

  await addLine(customerId, { slug: product.slug, sku: product.variants[0].sku, stitching: null, customColour: null, quantity: 2 });
  const review = await reviewCheckout(customerId, { addressId: null, address, saveAddress: false, billing: null, gift: { wrap: false, message: "", hidePrices: false }, measurements: {} });
  if (!review.ok) throw new Error(`review failed ${JSON.stringify(review)}`);
  await confirmCheckout(customerId, { attemptId: review.attemptId, reference: `${marker}-failed`, method: "UPI", outcome: "FAILURE" });
  const done = await confirmCheckout(customerId, { attemptId: review.attemptId, reference, method: "UPI", outcome: "SUCCESS" });
  if (done.kind !== "confirmed") throw new Error("not confirmed");
  orderId = done.orderId;
  const line = await db.orderItem.findFirstOrThrow({ where: { orderId }, select: { id: true } });
  const cancelled = await cancelLines(customerId, { orderId, itemIds: [line.id] });
  if (cancelled.kind !== "cancelled") throw new Error(`not cancelled: ${cancelled.kind}`);
});

afterAll(async () => {
  await purgeShopper(db, customerId);
  await db.variant.deleteMany({ where: { productId } });
  await db.product.deleteMany({ where: { id: productId } });
  await db.weaver.deleteMany({ where: { id: weaverId } });
  await db.category.deleteMany({ where: { id: categoryId } });
  await purgeStaff(db, marker);
});

describe("finance records", () => {
  it("are closed to support staff and to a shopper's id", async () => {
    for (const actor of [executive, customerId]) {
      await expect(listRefundQueue(actor, {})).rejects.toThrow(AccessDenied);
      await expect(getRefundCase(actor, orderId)).rejects.toThrow(AccessDenied);
      await expect(listPaymentAttempts(actor, {})).rejects.toThrow(AccessDenied);
      await expect(listInvoices(actor, {})).rejects.toThrow(AccessDenied);
      await expect(getFinanceInvoice(actor, orderId)).rejects.toThrow(AccessDenied);
    }
  });

  it("find one request by customer, order, payment and refund reference, with matching counts", async () => {
    const byName = await listRefundQueue(manager, { search: name });
    expect(byName.total).toBe(1);
    expect(byName.counts.find((c) => c.status === "PENDING_REVIEW")?.count).toBe(1);
    const [row] = byName.rows;
    expect(row.amountPaise).toBe(1_000_000);
    for (const search of [row.order, reference, row.code]) {
      const found = await listRefundQueue(manager, { search });
      expect(found.rows.map((r) => r.id), search).toContain(row.id);
    }
    // The status filter narrows the list but not the counts.
    const completed = await listRefundQueue(manager, { search: name, status: "COMPLETED" });
    expect(completed.total).toBe(0);
    expect(completed.counts).toEqual(byName.counts);
  });

  it("show the proof, the balances, both payment attempts and the invoice", async () => {
    const [row] = (await listRefundQueue(manager, { search: name })).rows;
    const found = await getRefundCase(manager, row.id);
    expect(found?.proof.proven).toBe(true);
    expect(found?.status).toBe("PENDING_REVIEW");
    expect(found?.preparedLabel).toBeTruthy();
    expect(found?.exception).toBeNull();
    expect(found?.proof.summary).toMatch(/^Cancellation confirmed/);
    expect(found?.items[0].requested?.money).toMatchObject({ paid: 1_000_000, thisRequest: 1_000_000, refunded: 0, left: 1_000_000 });
    expect(found?.payments.map((p) => p.outcome).sort()).toEqual(["FAILURE", "SUCCESS"]);
    expect(found?.destination?.reference).toBe(reference);
    expect(await getRefundCase(manager, "not-an-id")).toBeNull();

    const invoice = await getFinanceInvoice(manager, orderId);
    expect(invoice?.invoiceNumber).toBe(found?.invoiceNumber);
    expect(invoice?.totalPaise).toBe(1_000_000);
    expect((await listInvoices(manager, { search: name })).rows.map((i) => i.orderId)).toEqual([orderId]);
    const attempts = await listPaymentAttempts(manager, { search: marker, state: "FAILED" });
    expect(attempts.rows.map((p) => [p.reference, p.order])).toEqual([[`${marker}-failed`, row.order]]);
  });
});

describe("refund preparation", () => {
  it("is done once, by the finance agent, and refuses a claim on units already held", async () => {
    const [row] = (await listRefundQueue(manager, { search: name })).rows;
    const request = await db.refundRequest.findUniqueOrThrow({ where: { id: row.id }, include: { lines: true } });
    expect(await prepareWaitingRefund(row.id)).toBe(false);
    expect((await db.refundRequest.findUniqueOrThrow({ where: { id: row.id } })).version).toBe(request.version);
    expect(await db.orderEvent.count({ where: { orderId, type: "REFUND_PREPARED" } })).toBe(1);

    // A second request for the same units, as a faulty caller might make it.
    const again = await db.refundRequest.create({
      data: {
        orderId, businessKey: `${marker}-again`, amountPaise: request.amountPaise, reason: "Duplicate",
        lines: { create: { orderItemId: request.lines[0].orderItemId, unitOrdinals: [1], moneyPaise: 500_000n } },
      },
      select: { id: true },
    });
    try {
      expect(await prepareWaitingRefund(again.id)).toBe(false);
      expect(await prepareWaitingRefund(again.id)).toBe(false);
      const found = await getRefundCase(manager, again.id);
      expect(found).toMatchObject({ status: "REQUESTED", exception: "A unit is already held by another refund or an exchange" });
      expect(await db.auditLog.count({ where: { target: `refund:${again.id}`, action: "refund.prepare.exception" } })).toBe(1);
    } finally {
      await db.refundLine.deleteMany({ where: { refundRequestId: again.id } });
      await db.refundRequest.delete({ where: { id: again.id } });
    }
  });
});

// Last: these add orders, and the tests above count the first one only.
const events = (id: string) =>
  db.orderEvent.findMany({ where: { orderId: id, type: { in: ["PAYMENT_VERIFIED", "INVOICE_ISSUED"] } }, orderBy: { type: "asc" }, select: { type: true, actorKind: true, actorId: true } });
const buy = async (quantity: number, gift: boolean) => {
  const p = await db.product.findUniqueOrThrow({ where: { id: productId }, select: { slug: true, variants: { select: { sku: true } } } });
  await addLine(customerId, { slug: p.slug, sku: p.variants[0].sku, stitching: null, customColour: null, quantity });
  const review = await reviewCheckout(customerId, {
    addressId: null, address, saveAddress: false, billing: null, gift: { wrap: false, message: "", hidePrices: false }, measurements: {}, benefits: { code: "", points: 0, gift },
  });
  if (!review.ok) throw new Error(`review failed ${JSON.stringify(review)}`);
  return review.attemptId;
};

describe("the Finance Manager's decision", () => {
  const request = async () => {
    const [row] = (await listRefundQueue(manager, { search: name, status: "PENDING_REVIEW" })).rows;
    const found = await getRefundCase(manager, row.id);
    if (!found) throw new Error("no case");
    return found;
  };
  const stored = (id: string) => db.refundRequest.findUniqueOrThrow({ where: { id }, include: { attempts: true } });
  const mailed = (id: string, template: string) => db.mailMessage.count({ where: { template, eventKey: { contains: id } } });

  it("holds approval while Support is asked, and only Support can answer", async () => {
    const r = await request();
    const note = { version: r.version, note: "Was the parcel unopened?" };
    for (const actor of [executive, customerId]) {
      await expect(approveRefund(actor, r.id, note)).rejects.toThrow(AccessDenied);
      await expect(declineRefund(actor, r.id, note)).rejects.toThrow(AccessDenied);
      await expect(recordPayoutResult(actor, r.id, { reference: "x", outcome: "SUCCESS" })).rejects.toThrow(AccessDenied);
    }
    expect(await approveRefund(manager, r.id, { version: r.version, note: " " })).toEqual({ ok: false, problem: "empty" });
    expect(await askRefundQuestion(manager, r.id, note)).toEqual({ ok: true });
    const asked = await getRefundCase(manager, r.id);
    expect(asked).toMatchObject({ status: "PENDING_REVIEW", version: r.version + 1 });
    expect(await approveRefund(manager, r.id, { version: r.version + 1, note: "ok" })).toEqual({ ok: false, problem: "waiting" });
    expect(await askRefundQuestion(manager, r.id, { version: r.version + 1, note: "again" })).toEqual({ ok: false, problem: "pending" });

    const question = (await listRefundQuestions(executive)).find((q) => q.code === r.code);
    if (!question) throw new Error("question not listed");
    await expect(answerRefundQuestion(manager, question.id, { answer: "yes" })).rejects.toThrow(AccessDenied);
    expect(await answerRefundQuestion(executive, question.id, { answer: "Yes, unopened." })).toEqual({ ok: true });
    expect(await answerRefundQuestion(executive, question.id, { answer: "No" })).toEqual({ ok: false, problem: "answered" });
    expect((await getRefundCase(manager, r.id))?.questions.map((q) => q.answer?.text)).toEqual(["Yes, unopened."]);
  });

  it("reserves once, survives a failed payout, and completes once", async () => {
    const r = await request();
    expect(await approveRefund(manager, r.id, { version: r.version - 1, note: "Approved" })).toEqual({ ok: false, problem: "stale" });
    const twice = await Promise.all([1, 2].map(() => approveRefund(manager, r.id, { version: r.version, note: "Private: approved" })));
    expect(twice.filter((x) => x.ok)).toHaveLength(1);

    const processing = await getRefundCase(manager, r.id);
    expect(processing?.status).toBe("PROCESSING");
    expect(processing?.items[0].requested?.money).toMatchObject({ thisRequest: 1_000_000, reserved: 1_000_000, left: 0 });
    const first = processing?.payoutReference ?? "";
    expect(await recordPayoutResult(manager, r.id, { reference: `${first}-other`, outcome: "SUCCESS" })).toEqual({ ok: false, problem: "stale" });
    expect(await recordPayoutResult(manager, r.id, { reference: first, outcome: "FAILURE" })).toEqual({ ok: true });
    expect((await stored(r.id)).status).toBe("PENDING_REVIEW");
    expect(await mailed(r.id, "refund-completed")).toBe(0);

    const again = await request();
    expect(again.items[0].requested?.money).toMatchObject({ reserved: 0, thisRequest: 1_000_000, left: 1_000_000 });
    expect(await approveRefund(manager, r.id, { version: again.version, note: "Retry" })).toEqual({ ok: true });
    const second = (await getRefundCase(manager, r.id))?.payoutReference ?? "";
    expect(second).not.toBe(first);
    // The failed operation cannot report success late.
    expect(await recordPayoutResult(manager, r.id, { reference: first, outcome: "SUCCESS" })).toEqual({ ok: false, problem: "stale" });
    const results = await Promise.all([1, 2].map(() => recordPayoutResult(manager, r.id, { reference: second, outcome: "SUCCESS" })));
    expect(results).toEqual([{ ok: true }, { ok: true }]);

    const done = await stored(r.id);
    expect(done.status).toBe("COMPLETED");
    expect(done.reviewerId).toBe(manager);
    expect(done.attempts.map((a) => a.outcome).sort()).toEqual(["FAILURE", "SUCCESS"]);
    expect(await mailed(r.id, "refund-completed")).toBe(1);
    const mail = await db.mailMessage.findMany({ where: { eventKey: { contains: r.id } }, select: { body: true } });
    expect(mail.some((m) => m.body.includes("Private: approved"))).toBe(false);
    expect((await getRefundCase(manager, r.id))?.items[0].requested?.money).toMatchObject({ refunded: 1_000_000, left: 0 });
  });

  it("declines a claim on units already refunded, with no money and a generic message", async () => {
    const paid = await db.refundRequest.findFirstOrThrow({ where: { orderId, status: "COMPLETED" }, include: { lines: true } });
    const extra = await db.refundRequest.create({
      data: {
        orderId, businessKey: `${marker}-over`, amountPaise: paid.amountPaise, reason: "Duplicate",
        lines: { create: { orderItemId: paid.lines[0].orderItemId, unitOrdinals: [1], moneyPaise: 500_000n } },
      },
    });
    const approve = await approveRefund(manager, extra.id, { version: extra.version, note: "Try" });
    expect(approve).toEqual({ ok: false, problem: "state" });
    expect(await declineRefund(manager, extra.id, { version: extra.version, note: "Private reason" })).toEqual({ ok: true });
    expect(await declineRefund(manager, extra.id, { version: extra.version + 1, note: "Again" })).toEqual({ ok: false, problem: "state" });
    expect((await stored(extra.id)).attempts).toHaveLength(0);
    const mail = await db.mailMessage.findFirstOrThrow({ where: { eventKey: `refund-declined:${extra.id}` } });
    expect(mail.body).not.toContain("Private reason");
  });
});

describe("payment verification and invoices", () => {
  it("records the finance agent once for the paid order, and flags nothing", async () => {
    const agent = await db.staffUser.findUniqueOrThrow({ where: { email: "ai.finance@handloomhaat.invalid" }, select: { id: true } });
    expect(await events(orderId)).toEqual([
      { type: "INVOICE_ISSUED", actorKind: "AI_AGENT", actorId: agent.id },
      { type: "PAYMENT_VERIFIED", actorKind: "AI_AGENT", actorId: agent.id },
    ]);
    const { rows } = await listPaymentAttempts(manager, { search: reference });
    expect(rows.map((r) => [r.state, r.flag, r.invoiceOrderId])).toEqual([["VERIFIED", null, orderId]]);
  });

  it("makes one order and one invoice from simultaneous results, and flags a reused reference", async () => {
    const attemptId = await buy(1, false);
    const pay = { attemptId, reference: `${marker}-twice`, method: "CARD", outcome: "SUCCESS" } as const;
    const [a, b] = await Promise.all([confirmCheckout(customerId, pay), confirmCheckout(customerId, pay)]);
    if (a.kind !== "confirmed" || b.kind !== "confirmed") throw new Error("not confirmed");
    expect(b.orderId).toBe(a.orderId);
    expect(await db.invoice.count({ where: { orderId: a.orderId } })).toBe(1);
    expect(await events(a.orderId)).toHaveLength(2);

    const next = await buy(1, false);
    expect(await confirmCheckout(customerId, { ...pay, attemptId: next })).toEqual({ kind: "invalid" });
    const { rows } = await listPaymentAttempts(manager, { search: pay.reference });
    expect(rows).toHaveLength(1);
    expect(rows[0].flag).toMatch(/different payment/);
    await db.cartLine.deleteMany({ where: { customerId } });
  });

  it("list a payment whose amount no longer matches as a mismatch", async () => {
    const paid = await db.paymentAttempt.findUniqueOrThrow({ where: { reference }, select: { amountPaise: true } });
    await db.paymentAttempt.update({ where: { reference }, data: { amountPaise: paid.amountPaise + 100n } });
    try {
      const { rows } = await listPaymentAttempts(manager, { search: reference, state: "MISMATCH" });
      expect(rows.map((r) => r.reason)).toEqual(["Amount differs from the order total"]);
      expect((await listPaymentAttempts(manager, { search: reference, state: "VERIFIED" })).total).toBe(0);
    } finally {
      await db.paymentAttempt.update({ where: { reference }, data: { amountPaise: paid.amountPaise } });
    }
  });

  it("confirms an order with nothing to pay, with a ₹0 invoice and no payment", async () => {
    const membership = await db.membership.upsert({ where: { customerId }, update: {}, create: { customerId }, select: { id: true } });
    const coupon = await db.giftCoupon.create({ data: { membershipId: membership.id, issueYear: 2026, valuePaise: 1_500_000n, expiresOn: new Date("2099-12-31") } });
    await db.couponEntry.create({ data: { giftCouponId: coupon.id, eventKey: `issue:${coupon.id}`, amountPaise: 1_500_000n } });
    const attemptId = await buy(1, true);
    const done = await confirmCheckout(customerId, { attemptId, reference: `${marker}-free`, method: "UPI", outcome: "SUCCESS" });
    if (done.kind !== "confirmed") throw new Error(`not confirmed: ${done.kind}`);
    expect(await db.paymentAttempt.count({ where: { checkoutAttemptId: attemptId } })).toBe(0);
    expect((await events(done.orderId)).map((e) => e.type)).toEqual(["INVOICE_ISSUED"]);
    const invoice = await getFinanceInvoice(manager, done.orderId);
    expect(invoice).toMatchObject({ totalPaise: 0, payment: null, totals: { couponPaise: 500_000, exchangeCreditPaise: 0 } });

    // A later price change leaves the issued invoice as it was.
    await db.variant.updateMany({ where: { productId }, data: { pricePaise: 900_000n } });
    expect(await getFinanceInvoice(manager, done.orderId)).toEqual(invoice);
  });
});

describe("financial settings", () => {
  it("are the Finance Manager's alone, apply to the next checkout and leave the old invoice", async () => {
    await expect(getFinanceSettings(executive)).rejects.toThrow(AccessDenied);
    await expect(saveFinanceSettings(executive, {}, {})).rejects.toThrow(AccessDenied);
    const before = await getFinanceSettings(manager);
    const invoice = await getFinanceInvoice(manager, orderId);
    const product = await db.product.findUniqueOrThrow({ where: { id: productId }, select: { slug: true, variants: { select: { sku: true } } } });
    await addLine(customerId, { slug: product.slug, sku: product.variants[0].sku, stitching: null, customColour: null, quantity: 1 });
    const form = { addressId: null, address, saveAddress: false, billing: null, gift: { wrap: false, message: "", hidePrices: false }, measurements: {} };
    const reviewed = await reviewCheckout(customerId, form);
    if (!reviewed.ok) throw new Error("review failed");

    const next = { ...before, gst: before.gst === 12 ? 5 : 12 };
    try {
      expect(await saveFinanceSettings(manager, { ...before, gst: -1 }, before)).toEqual({ ok: false, problem: "invalid", fields: ["gst"] });
      expect(await saveFinanceSettings(manager, next, before)).toEqual({ ok: true, changed: 1 });
      expect(await saveFinanceSettings(manager, before, before)).toEqual({ ok: false, problem: "changed" });
      const log = await db.auditLog.findFirstOrThrow({ where: { action: "settings.financial", actorId: manager } });
      expect(log.changes).toMatchObject({ before: { "tax.gstBps": before.gst * 100 }, after: { "tax.gstBps": next.gst * 100 } });

      // A checkout reviewed under the old rate is shown again before it is paid.
      const paid = await confirmCheckout(customerId, { attemptId: reviewed.attemptId, reference: `${marker}-old-rate`, method: "UPI", outcome: "SUCCESS" });
      expect(paid).toMatchObject({ kind: "review", reason: "QUOTE_CHANGED" });
      expect(await getFinanceInvoice(manager, orderId)).toEqual(invoice);
    } finally {
      const now = await getFinanceSettings(manager);
      await saveFinanceSettings(manager, before, now);
    }
    expect(await getFinanceSettings(manager)).toEqual(before);
  });
});
