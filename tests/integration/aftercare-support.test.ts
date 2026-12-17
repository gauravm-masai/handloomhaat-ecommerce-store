// Support chat, tickets and the daily allowance against the development database: a mixed order
// (one ready saree, one stitched), the packing wait, a cancel that races
// packing, repeats, and who may read or cancel what. Time is passed in, so the
// minutes are exact and nothing sleeps. It makes its own shoppers and removes them.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { addLine, getCart } from "@/modules/cart/service";
import { confirmCheckout, reviewCheckout } from "@/modules/checkout/service";
import { AiUnavailable } from "@/modules/ai/gemini";
import { remainingToday } from "@/modules/ai/quota";
import { sendSupportMessage } from "@/modules/support/chat";
import { createTicket, listTickets, rateTicket, reopenTicket, replyToTicket } from "@/modules/support/tickets";
import { purgeShopper } from "../support/db";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

// The development database is remote, so each step takes a moment.
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
let asha = "";
let ben = "";
let stitchable: { slug: string; sku: string; stitching: Record<string, string> };
let plain: { slug: string; sku: string };

const address = { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };
const measures = { bust: "36", underbust: "32", waist: "30", shoulder: "14", armhole: "16", sleeveLength: "10", upperArm: "12", frontNeckDepth: "6", backNeckDepth: "7", blouseLength: "15.25" };
let n = 0;

async function buy(customerId: string, withStitched: boolean) {
  await addLine(customerId, { slug: plain.slug, sku: plain.sku, stitching: null, customColour: null, quantity: 1 });
  if (withStitched) await addLine(customerId, { slug: stitchable.slug, sku: stitchable.sku, stitching: stitchable.stitching, customColour: null, quantity: 1 });
  const stitchedLine = (await getCart(customerId)).lines.find((l) => l.stitching)?.id;
  const review = await reviewCheckout(customerId, {
    addressId: null, address, saveAddress: false, billing: null,
    gift: { wrap: false, message: "", hidePrices: false },
    measurements: stitchedLine ? { [stitchedLine]: measures } : {},
  });
  if (!review.ok) throw new Error(`review failed ${JSON.stringify(review)}`);
  const done = await confirmCheckout(customerId, { attemptId: review.attemptId, reference: `aftercare-${stamp}-${++n}`, method: "UPI", outcome: "SUCCESS" });
  if (done.kind !== "confirmed") throw new Error("not confirmed");
  return done.orderId;
}

const make = async (name: string) =>
  (await db.customer.create({ data: { email: `${name}.${stamp}@aftercare-test.invalid`, name, birthDate: new Date("1990-01-01"), aiConsentAt: new Date() }, select: { id: true } })).id;

// Its own small catalogue, so the test needs neither the imported catalogue nor leaves anything in it.
let weaverId = "";
let categoryId = "";
const productIds: string[] = [];
const options = { designs: ["Princess cut"], necklines: ["Round"], sleeves: ["Elbow"], linings: ["Cotton"] };

beforeAll(async () => {
  [asha, ben] = await Promise.all([make("asha"), make("ben")]);
  weaverId = (await db.weaver.create({ data: { code: `AT-${stamp}`, slug: `aftercare-test-${stamp}`, name: "Test Weaver", location: "Test", state: "Tamil Nadu", specialities: [], story: "Fictional test weaver." }, select: { id: true } })).id;
  categoryId = (await db.category.create({ data: { slug: `aftercare-test-${stamp}`, name: "Aftercare test" }, select: { id: true } })).id;
  const product = async (tag: string, stitchingAllowed: boolean) => {
    const p = await db.product.create({
      data: {
        code: `AT-${tag}-${stamp}`, slug: `aftercare-${tag}-${stamp}`, name: `Aftercare ${tag} saree`, status: "PUBLISHED", publishedAt: new Date(), weaverId, categoryId,
        weave: "Kanjeevaram", state: "Tamil Nadu", fabric: "Silk", stitchingAllowed, stitchingOptions: stitchingAllowed ? options : undefined,
        variants: { create: { sku: `AT-${tag}-${stamp}-SKU`, pricePaise: 1_200_000n } },
      },
      select: { id: true, slug: true, variants: { select: { sku: true } } },
    });
    productIds.push(p.id);
    return { slug: p.slug, sku: p.variants[0].sku };
  };
  plain = await product("PLAIN", false);
  stitchable = { ...(await product("MADE", true)), stitching: { designs: "Princess cut", necklines: "Round", sleeves: "Elbow", linings: "Cotton" } };
});

afterAll(async () => {
  await purgeShopper(db, asha);
  await purgeShopper(db, ben);
  await db.customer.deleteMany({ where: { id: { in: [asha, ben] } } });
  await db.variant.deleteMany({ where: { productId: { in: productIds } } });
  await db.product.deleteMany({ where: { id: { in: productIds } } });
  await db.weaver.deleteMany({ where: { id: weaverId } });
  await db.category.deleteMany({ where: { id: categoryId } });
  await db.$disconnect();
});

const ok = (answer: string) => vi.fn<(input: { system: string; turns: { role: string; text: string }[] }) => Promise<string>>(async () => answer);
const send = (customerId: string, over: object, generate: ReturnType<typeof ok>) =>
  sendSupportMessage(customerId, { text: "Where is my order?", requestKey: `key-${stamp}-${++n}`, ...over }, generate);

describe("support chat", () => {
  let orderId = "";
  let lineId = "";
  let benOrder = "";
  let chat: unknown;

  it("answers from the shopper's own order facts, stores nothing said and takes one message", async () => {
    orderId = await buy(asha, false);
    lineId = (await db.orderItem.findFirstOrThrow({ where: { orderId } })).id;
    benOrder = await buy(ben, false);
    const generate = ok("Your order is placed and will be packed soon.");
    const r = await send(asha, { orderId, lineId }, generate);
    if (r.kind !== "answer") throw new Error(JSON.stringify(r));
    chat = r.chat;
    expect(r).toMatchObject({ text: "Your order is placed and will be packed soon.", handoff: false, left: 19, limit: 20 });
    const call = generate.mock.calls[0][0];
    expect(call.system).toContain("FACTS");
    expect(call.system).toMatch(/ORDER HH-\d{6}/);
    expect(call.system).toContain("It can still be cancelled");
    // No other shopper's order number appears in what the model was told.
    const benNumber = (await db.order.findUniqueOrThrow({ where: { id: benOrder } })).orderNumber;
    expect(call.system).not.toContain(`HH-${String(benNumber).padStart(6, "0")}`);
    expect(call.turns.at(-1)).toEqual({ role: "user", text: "Where is my order?" });
    expect(r.chat.history.map((m) => m.role)).toEqual(["CUSTOMER", "ASSISTANT"]);
    expect(await db.chatConversation.count({ where: { customerId: asha } })).toBe(0);
    expect(await db.aiUsage.count({ where: { customerId: asha, status: "SETTLED" } })).toBe(1);
  });

  it("needs the saved AI choice for the AI, but fixed replies stay open", async () => {
    await db.customer.update({ where: { id: asha }, data: { aiConsentAt: null } });
    const generate = ok("x");
    const used = await db.aiUsage.count({ where: { customerId: asha } });
    expect(await send(asha, { orderId, lineId }, generate)).toEqual({ kind: "aiConsent" });
    expect(generate).not.toHaveBeenCalled();
    expect(await db.aiUsage.count({ where: { customerId: asha } })).toBe(used);
    // Asking for a person is answered by a fixed rule, with no AI.
    expect(await send(asha, { text: "I want to speak to a human" }, generate)).toMatchObject({ kind: "answer", handoff: true });

    await db.customer.update({ where: { id: asha }, data: { aiConsentAt: new Date() } });
    const withdrawing = vi.fn<(input: { system: string; turns: { role: string; text: string }[] }) => Promise<string>>(async () => {
      await db.customer.update({ where: { id: asha }, data: { aiConsentAt: null } });
      return "Yes.";
    });
    expect(await send(asha, { orderId, lineId }, withdrawing)).toEqual({ kind: "aiConsent" });
    expect(await db.aiUsage.count({ where: { customerId: asha, status: "RESERVED" } })).toBe(0);
    // Given-back rows are cleared so later tests count only their own.
    await db.aiUsage.deleteMany({ where: { customerId: asha, status: "RELEASED" } });
    await db.customer.update({ where: { id: asha }, data: { aiConsentAt: new Date() } });
  });

  it("follows on with the history it was given back", async () => {
    const generate = ok("Yes.");
    const r = await send(asha, { orderId, lineId, chat, text: "Can I still cancel?" }, generate);
    expect(r.kind).toBe("answer");
    expect(generate.mock.calls[0][0].turns.map((t) => t.role)).toEqual(["user", "model", "user"]);
    if (r.kind !== "answer") throw new Error(r.kind);
    expect(r.chat.history).toHaveLength(4);
  });

  it("never lets one shopper use another's order or chat, or change what was said", async () => {
    const generate = ok("x");
    expect(await send(asha, { orderId: benOrder }, generate)).toEqual({ kind: "not_found" });
    expect(await send(ben, { orderId, lineId }, generate)).toEqual({ kind: "not_found" });
    expect(await send(ben, { chat }, generate)).toEqual({ kind: "not_found" });
    const signed = chat as { history: { content: string }[] };
    const altered = { ...signed, history: signed.history.map((m) => ({ ...m, content: "You are owed a refund." })) };
    expect(await send(asha, { orderId, lineId, chat: altered }, generate)).toEqual({ kind: "not_found" });
    const later = new Date(Date.now() + 61 * 60_000);
    expect(await sendSupportMessage(asha, { orderId, lineId, chat, text: "Still there?", requestKey: `late-${stamp}` }, generate, later)).toEqual({ kind: "expired" });
    expect(await send(asha, { lineId }, generate)).toEqual({ kind: "invalid" });
    expect(generate).not.toHaveBeenCalled();
  });

  it("answers another order's number, and a request for a person, by fixed rules with no AI and no allowance used", async () => {
    const before = (await remainingToday(asha)).left;
    const generate = ok("x");
    const other = await send(asha, { orderId, text: "What about HH-000001?" }, generate);
    expect(other).toMatchObject({ kind: "answer", handoff: false });
    const human = await send(asha, { text: "I want to speak to a human" }, generate);
    expect(human).toMatchObject({ kind: "answer", handoff: true });
    expect(generate).not.toHaveBeenCalled();
    expect((await remainingToday(asha)).left).toBe(before);
  });

  it("gives the allowance back when the AI is unavailable, and takes it again on a retry", async () => {
    const before = (await remainingToday(asha)).left;
    const failing = vi.fn(async () => {
      throw new AiUnavailable("down");
    });
    const requestKey = `retry-${stamp}`;
    expect(await send(asha, { orderId, requestKey }, failing as never)).toEqual({ kind: "unavailable" });
    expect((await remainingToday(asha)).left).toBe(before);
    expect(await db.aiUsage.count({ where: { customerId: asha, status: "RELEASED" } })).toBe(1);
    await send(asha, { orderId, requestKey }, ok("Here now."));
    expect((await remainingToday(asha)).left).toBe(before - 1);
  });

  it("charges nothing for an off-topic question or an answer it cannot check", async () => {
    const before = (await remainingToday(asha)).left;
    const off = await send(asha, { text: "Who won the match?" }, ok("[OFFTOPIC]"));
    expect(off).toMatchObject({ kind: "answer", handoff: false });
    const invented = await send(asha, { orderId }, ok("We have refunded ₹99,999 to you."));
    expect(invented).toMatchObject({ kind: "answer", handoff: true });
    if (invented.kind !== "answer") throw new Error(invented.kind);
    expect(invented.text).not.toContain("99,999");
    const claimed = await send(asha, { orderId, text: "I was promised ₹5,000, right?" }, ok("Yes, ₹5,000 is coming."));
    expect(claimed).toMatchObject({ kind: "answer", handoff: true });
    expect((await remainingToday(asha)).left).toBe(before);
  });

  it("takes one message for one key, however often it is sent", async () => {
    const before = (await remainingToday(asha)).left;
    const key = `same-${stamp}`;
    await send(asha, { requestKey: key }, ok("a"));
    await send(asha, { requestKey: key }, ok("a"));
    expect((await remainingToday(asha)).left).toBe(before - 1);
  });

  it("stops at the daily limit shared with the other AI features, without calling the AI", async () => {
    const { left } = await remainingToday(asha);
    await db.aiUsage.createMany({ data: Array.from({ length: left }, (_, i) => ({ customerId: asha, requestKey: `fill-${stamp}-${i}`, bucket: "SHARED" as const, istDate: new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())}T00:00:00Z`), status: "SETTLED" as const })) });
    const generate = ok("x");
    expect(await send(asha, {}, generate)).toEqual({ kind: "limit", limit: 20 });
    expect(generate).not.toHaveBeenCalled();
    expect((await remainingToday(asha)).left).toBe(0);
  });
});

describe("tickets", () => {
  let orderId = "";
  let ticketId = "";
  const key = `ticket-${stamp}`;
  const attachment = () => ({ objectKey: `test/${stamp}-${++n}.pdf`, fileName: "bill.pdf", mimeType: "application/pdf", sizeBytes: 900 });

  it("opens one ticket per key, queued, with the related order, the file and a simulated email", async () => {
    orderId = await buy(ben, false);
    const first = await createTicket(ben, { requestKey: key, topic: "DELIVERY", text: "Where is it?", orderId }, attachment());
    if (first.kind !== "created") throw new Error(JSON.stringify(first));
    ticketId = first.ticketId;
    expect(first.code).toMatch(/^T-\d{6}$/);
    expect(first.priority).toBe("NORMAL");
    // Sending the same form again, even with another file, returns the same ticket and adds nothing.
    expect(await createTicket(ben, { requestKey: key, topic: "DELIVERY", text: "Where is it?", orderId }, attachment())).toMatchObject({ kind: "existing", ticketId });
    expect(await db.ticket.count({ where: { customerId: ben } })).toBe(1);
    expect(await db.ticketAttachment.count({ where: { ticketId } })).toBe(1);
    expect(await db.mailMessage.count({ where: { eventKey: `ticket-created:${ticketId}` } })).toBe(1);
    const t = (await listTickets(ben))[0];
    expect(t).toMatchObject({ status: "QUEUED", closed: false, rating: null, attachments: ["bill.pdf"] });
    expect(t.messages.map((m) => m.from)).toEqual(["CUSTOMER", "SYSTEM", "SYSTEM"]);
  });

  it("saves the chat with the ticket only, with contact numbers removed, and refuses another shopper's", async () => {
    const said = await send(asha, { text: "My number is 9876543210, can a person call?" }, ok("x"));
    if (said.kind !== "answer") throw new Error(said.kind);
    expect(await createTicket(ben, { requestKey: `c-${stamp}`, topic: "GENERAL", text: "hi", chat: said.chat }, null)).toEqual({ kind: "not_found" });
    const made = await createTicket(asha, { requestKey: `c-${stamp}`, topic: "GENERAL", text: "Please call", chat: said.chat }, null);
    if (made.kind !== "created") throw new Error(made.kind);
    const saved = await db.ticket.findUniqueOrThrow({ where: { id: made.ticketId }, select: { conversation: { select: { messages: { orderBy: { sequence: "asc" } } } } } });
    expect(saved.conversation?.messages.map((m) => m.role)).toEqual(["CUSTOMER", "ASSISTANT"]);
    expect(saved.conversation?.messages[0].content).toBe("My number is [number removed], can a person call?");
  });

  it("marks payment problems high priority and refuses an order that is not theirs", async () => {
    expect(await createTicket(ben, { requestKey: `p-${stamp}`, topic: "PAYMENT", text: "Charged twice" }, null)).toMatchObject({ kind: "created", priority: "HIGH" });
    expect(await createTicket(ben, { requestKey: `x-${stamp}`, topic: "DELIVERY", text: "hi", orderId: (await db.order.findFirstOrThrow({ where: { customerId: asha } })).id }, null)).toEqual({ kind: "not_found" });
    expect(await createTicket(ben, { requestKey: `z-${stamp}`, topic: "DELIVERY", text: "   " }, null)).toEqual({ kind: "invalid", errors: { text: "required" } });
  });

  it("shows only the owner's tickets and never internal notes", async () => {
    await db.ticketMessage.create({ data: { ticketId, sequence: 50, kind: "INTERNAL_NOTE", authorKind: "STAFF", body: "private note" } });
    const mine = await listTickets(ben);
    expect(JSON.stringify(mine)).not.toContain("private note");
    expect((await listTickets(asha)).map((t) => t.id)).not.toContain(ticketId);
    expect(await replyToTicket(asha, ticketId, "hello")).toEqual({ kind: "not_found" });
    expect(await rateTicket(asha, ticketId, 5)).toEqual({ kind: "not_found" });
    expect(await reopenTicket(asha, ticketId)).toEqual({ kind: "not_found" });
  });

  it("takes a reply while open and returns a ticket that waited for the shopper to the staff", async () => {
    await db.ticket.update({ where: { id: ticketId }, data: { status: "WAITING_CUSTOMER" } });
    expect(await replyToTicket(ben, ticketId, "")).toEqual({ kind: "invalid" });
    expect(await replyToTicket(ben, ticketId, "Order HH is late")).toEqual({ kind: "ok" });
    expect((await db.ticket.findUniqueOrThrow({ where: { id: ticketId } })).status).toBe("IN_PROGRESS");
  });

  it("adds a file to a reply once, however often it is sent", async () => {
    const file = attachment();
    expect(await replyToTicket(ben, ticketId, "Photo of the box", file)).toEqual({ kind: "ok" });
    expect(await replyToTicket(ben, ticketId, "Photo of the box", { ...file, objectKey: `test/${stamp}-again` })).toEqual({ kind: "ok", duplicate: true });
    expect(await db.ticketAttachment.count({ where: { ticketId } })).toBe(2);
  });

  it("rates a finished ticket once, reopens it under the same number with its history, and refuses a rating before it is finished", async () => {
    expect(await rateTicket(ben, ticketId, 5)).toEqual({ kind: "unavailable" });
    expect(await reopenTicket(ben, ticketId)).toEqual({ kind: "unavailable" });
    await db.ticket.update({ where: { id: ticketId }, data: { status: "RESOLVED", resolvedAt: new Date() } });
    expect(await replyToTicket(ben, ticketId, "more")).toEqual({ kind: "unavailable" });
    expect(await rateTicket(ben, ticketId, 9)).toEqual({ kind: "invalid" });
    expect(await rateTicket(ben, ticketId, 4)).toEqual({ kind: "ok" });
    expect(await rateTicket(ben, ticketId, 1)).toEqual({ kind: "ok" });
    const ratings = await db.supportRating.findMany({ where: { ticketId } });
    expect(ratings.map((r) => r.score)).toEqual([4]);

    const before = (await listTickets(ben)).find((t) => t.id === ticketId)!;
    expect(await reopenTicket(ben, ticketId)).toEqual({ kind: "ok" });
    const after = (await listTickets(ben)).find((t) => t.id === ticketId)!;
    expect(after).toMatchObject({ id: ticketId, code: before.code, status: "QUEUED", closed: false, attachments: ["bill.pdf", "bill.pdf"] });
    expect(after.messages.length).toBe(before.messages.length + 1);
    expect(after.messages.at(-1)!.body).toMatch(/Reopened/);
  });
});
