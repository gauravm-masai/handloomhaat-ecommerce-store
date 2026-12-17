import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { purgeShopper, testDb } from "../support/db";
import { registerShopper, removeShoppers } from "../support/shopper";

// Support centre in the browser: a shopper with a delivered order chats, is handed to a
// human by a fixed rule, sends a ticket with a PDF (a fake PDF is refused first), and
// later rates and reopens it once it is resolved. Orders are written into the database.
const db = testDb();
const made: string[] = [];
const cleanup: (() => Promise<void>)[] = [];
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
const overflowOf = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * While a page streams in, React keeps a hidden copy of it (div[hidden] with an id like "S:0") until
 * it moves the content into place, about a fifth of a second. Label and text lookups count hidden
 * elements, so wait for the copy to go before using them. Users never see it.
 */
async function settled(page: Page) {
  await page.waitForFunction(() => document.querySelector("[hidden][id^='S:']") === null);
}

async function deliveredOrders(email: string) {
  const tag = randomUUID().slice(0, 8);
  const customer = await db.customer.findUniqueOrThrow({ where: { email }, select: { id: true } });
  const weaver = await db.weaver.create({ data: { code: `RE-${tag}`, slug: `returns-e2e-${tag}`, name: "Test Weaver", location: "Test", state: "Tamil Nadu", specialities: [], story: "Fictional." } });
  const category = await db.category.create({ data: { slug: `returns-e2e-${tag}`, name: "Returns e2e" } });
  const product = await db.product.create({
    data: { code: `RE-${tag}`, slug: `returns-e2e-${tag}`, name: "Returns test saree", status: "PUBLISHED", publishedAt: new Date(), weaverId: weaver.id, categoryId: category.id, weave: "Kanjeevaram", state: "Tamil Nadu", fabric: "Silk", variants: { create: { sku: `RE-${tag}`, pricePaise: 1_200_000n } } },
    include: { variants: true },
  });
  const address = { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };
  const place = async (daysAgo: number) => {
    const attempt = await db.checkoutAttempt.create({ data: { customerId: customer.id, cartVersion: BigInt(daysAgo), quoteHash: `${tag}-${daysAgo}`, quoteJson: {}, status: "CONFIRMED" } });
    const when = new Date(Date.now() - daysAgo * 86_400_000);
    const order = await db.order.create({
      data: {
        customerId: customer.id, checkoutAttemptId: attempt.id, status: "DELIVERED", confirmedAt: new Date(when.getTime() - 3_600_000), addressSnapshot: { delivery: address, billing: null }, policySnapshot: { gstBps: 1800 },
        promisedDate: when, totalPaise: 1_200_000n,
        items: { create: { lineNumber: 1, productId: product.id, sourceVariantId: product.variants[0].id, weaverId: weaver.id, productName: "Returns test saree", weaverName: "Test Weaver", weave: "Kanjeevaram", state: "Tamil Nadu", fabric: "Silk", productSnapshot: { sku: product.variants[0].sku, colour: "Maroon", size: "", imageKey: null }, configSnapshot: { stitching: null, customColour: null }, quantity: 1, unitPricePaise: 1_200_000n, paidPaise: 1_200_000n, unitAllocations: [{}] } },
        events: { create: { eventKey: `e2e-delivered-${tag}-${daysAgo}`, type: "DELIVERED", actorKind: "SYSTEM", occurredAt: when } },
      },
    });
    return order.id;
  };
  const recent = await place(1);
  const old = await place(9);
  cleanup.push(async () => {
    const keys = (await db.ticketAttachment.findMany({ where: { ticket: { customerId: customer.id } }, select: { objectKey: true } })).map((e) => e.objectKey);
    if (keys.length) await createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!).storage.from("handloomhaat-support").remove(keys);
    await purgeShopper(db, customer.id);
    await db.variant.deleteMany({ where: { productId: product.id } });
    await db.product.delete({ where: { id: product.id } });
    await db.weaver.delete({ where: { id: weaver.id } });
    await db.category.delete({ where: { id: category.id } });
  });
  return { recent, old, customerId: customer.id };
}

test.afterAll(async () => {
  for (const run of cleanup) await run();
  await removeShoppers(made);
});

test("a handoff opens a prefilled ticket; a fake PDF is refused and the form kept; a real one makes one ticket", async ({ page }) => {
  const email = await registerShopper(page);
  made.push(email);
  const { recent } = await deliveredOrders(email);
  await page.goto(`/help?order=${recent}`);
  await expect(page.getByRole("heading", { level: 1, name: "Customer support" })).toBeVisible();
  await settled(page);
  await expect(page.getByLabel("Select order")).toHaveValue(/^HH-\d+ · /);
  await expect(page.getByText(/messages left today/)).toBeVisible();
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);

  // A request for a person is answered by a fixed rule, with no AI, and opens the ticket form with the words kept.
  await page.getByLabel("Support question").fill("I want to speak to a human about my parcel");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Human assistance" })).toBeVisible();
  await expect(dialog.getByLabel("Describe the issue")).toHaveValue("I want to speak to a human about my parcel");
  await expect(dialog.getByLabel("Related purchase")).toContainText("HH-");

  await dialog.getByLabel("Describe the issue").fill("");
  await dialog.getByRole("button", { name: "Submit ticket" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Describe the issue");

  await dialog.getByLabel("Describe the issue").fill("The parcel box was open when it arrived");
  await dialog.getByLabel(/Supporting photo or PDF/).setInputFiles({ name: "bill.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ not a pdf at all") });
  await dialog.getByRole("button", { name: "Submit ticket" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Choose a JPG, PNG, WebP or PDF");
  await expect(dialog.getByLabel("Describe the issue")).toHaveValue("The parcel box was open when it arrived");
  expect(await db.ticket.count({ where: { customer: { email } } })).toBe(0);

  await dialog.getByLabel(/Supporting photo or PDF/).setInputFiles({ name: "bill.pdf", mimeType: "application/pdf", buffer: PDF });
  await dialog.getByRole("button", { name: "Submit ticket" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Ticket T-\d{6} created/ })).toBeVisible();
  await expect(page.getByText("Queued for human support").first()).toBeVisible();
  expect(await db.ticket.count({ where: { customer: { email } } })).toBe(1);
  const ticket = await db.ticket.findFirstOrThrow({ where: { customer: { email } }, include: { attachments: true } });
  expect(ticket.attachments).toHaveLength(1);
  expect(ticket.conversationId).not.toBeNull();
  expect(ticket.attachments[0].objectKey.startsWith("support/")).toBe(true);

  // View it, reply, then (once Human Support resolves it) rate and reopen it under the same number.
  await page.getByRole("button", { name: "View conversation" }).click();
  await page.getByRole("dialog").getByLabel("Add a reply").fill("Photo attached above");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByRole("dialog").getByText("Photo attached above")).toBeVisible();
  await db.ticket.update({ where: { id: ticket.id }, data: { status: "RESOLVED", resolvedAt: new Date() } });
  await page.reload();
  await page.getByRole("button", { name: "View conversation" }).click();
  const detail = page.getByRole("dialog");
  await detail.getByLabel("Rate this interaction").selectOption("4");
  await detail.getByRole("button", { name: "Submit rating" }).click();
  await expect(detail.getByText("Rated 4/5")).toBeVisible();
  await detail.getByRole("button", { name: "Reopen issue" }).click();
  await expect(detail.getByText("Queued for human support")).toBeVisible();
  await expect(detail.getByText(/Reopened/)).toBeVisible();
  expect((await db.ticket.findUniqueOrThrow({ where: { id: ticket.id } })).status).toBe("QUEUED");
  expect(await db.ticket.count({ where: { customer: { email } } })).toBe(1);
});

test("the chat answers, or says plainly that AI is not available; FAQs and tickets stay open", async ({ page }) => {
  const email = await registerShopper(page);
  made.push(email);
  const { recent } = await deliveredOrders(email);
  await page.goto(`/help?order=${recent}`);
  await settled(page);
  // Without the saved AI choice the chat explains what to do and tickets stay open.
  await page.getByRole("button", { name: "Where is my order?" }).click();
  await expect(page.getByText("Tick the AI assistant box above to chat.")).toBeVisible();
  await page.getByLabel(/use the AI assistant/).check();
  await page.getByRole("button", { name: "Where is my order?" }).click();
  const log = page.getByRole("log");
  // Either the model answered (greeting plus two messages) or the page says AI is not available.
  await expect(async () => {
    const answered = (await log.locator("p").count()) >= 3;
    const unavailable = await page.getByText("AI is not available right now").isVisible();
    expect(answered || unavailable).toBe(true);
  }).toPass({ timeout: 40_000 });
  await expect(page.getByRole("button", { name: "Create a ticket" })).toBeEnabled();
  await page.getByText("Can I cancel an item?").click();
  await expect(page.getByText(/until packing starts/)).toBeVisible();
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);

  // Another order's number is answered by a fixed rule.
  await page.getByLabel("Support question").fill("Where is HH-000001?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("I can only discuss the selected order.")).toBeVisible();
});

test("a guest sees the FAQs and a sign-in prompt, not the chat", async ({ page }) => {
  await page.goto("/help");
  await expect(page.getByRole("link", { name: "Sign in for support" })).toBeVisible();
  await expect(page.getByLabel("Support question")).toHaveCount(0);
  await page.getByText("How do I speak to someone?").click();
  await expect(page.getByText(/open a ticket directly/)).toBeVisible();
  const response = await page.request.post("/api/support/chat", { data: { text: "hello", requestKey: "guest-key-123456" } });
  expect(response.status()).toBe(401);
  const ticket = await page.request.post("/api/support/tickets", { multipart: { requestKey: "guest-key-123456", topic: "GENERAL", text: "hi" } });
  expect(ticket.status()).toBe(401);
});
