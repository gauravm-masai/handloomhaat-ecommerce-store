import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { purgeShopper, testDb } from "../support/db";
import { registerShopper, removeShoppers } from "../support/shopper";

// A mixed order (one ready saree, one made to order) is written straight into the
// database for a new shopper, so the page can be checked without a catalogue.
// Tracking, the cancel dialog, a refused cancel and another shopper's access.
const db = testDb();
const made: string[] = [];
const cleanup: (() => Promise<void>)[] = [];
let orderId = "";
let readyLine = "";

const overflowOf = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function placeMixedOrder(email: string) {
  const tag = randomUUID().slice(0, 8);
  const customer = await db.customer.findUniqueOrThrow({ where: { email }, select: { id: true } });
  const weaver = await db.weaver.create({ data: { code: `AE-${tag}`, slug: `aftercare-e2e-${tag}`, name: "Test Weaver", location: "Test", state: "Tamil Nadu", specialities: [], story: "Fictional." } });
  const category = await db.category.create({ data: { slug: `aftercare-e2e-${tag}`, name: "Aftercare e2e" } });
  const product = (n: string) =>
    db.product.create({
      data: { code: `AE-${n}-${tag}`, slug: `aftercare-e2e-${n}-${tag}`, name: `Test ${n} saree`, status: "PUBLISHED", publishedAt: new Date(), weaverId: weaver.id, categoryId: category.id, weave: "Kanjeevaram", state: "Tamil Nadu", fabric: "Silk", variants: { create: { sku: `AE-${n}-${tag}`, pricePaise: 1_200_000n } } },
      include: { variants: true },
    });
  const [plain, custom] = [await product("READY"), await product("MADE")];
  const attempt = await db.checkoutAttempt.create({ data: { customerId: customer.id, cartVersion: 1n, quoteHash: tag, quoteJson: {}, status: "CONFIRMED" } });
  const address = { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };
  const item = (n: number, p: typeof plain, customised: boolean) => ({
    lineNumber: n, productId: p.id, sourceVariantId: p.variants[0].id, weaverId: weaver.id, productName: p.name, weaverName: "Test Weaver", weave: "Kanjeevaram", state: "Tamil Nadu", fabric: "Silk",
    productSnapshot: { sku: p.variants[0].sku, colour: "Maroon", size: "", imageKey: null }, configSnapshot: { stitching: null, customColour: null }, customised, quantity: 1,
    unitPricePaise: 1_200_000n, stitchingPaise: customised ? 120_000n : 0n, paidPaise: customised ? 1_320_000n : 1_200_000n, unitAllocations: [{}],
    ...(customised ? { productionJob: { create: { weaverId: weaver.id, dueDate: new Date(Date.now() + 10 * 864e5) } } } : {}),
  });
  const order = await db.order.create({
    data: {
      customerId: customer.id, checkoutAttemptId: attempt.id, addressSnapshot: { delivery: address, billing: null }, policySnapshot: { gstBps: 1800 },
      promisedDate: new Date(Date.now() + 12 * 864e5), totalPaise: 2_520_000n, items: { create: [item(1, plain, false), item(2, custom, true)] },
    },
    include: { items: true },
  });
  orderId = order.id;
  readyLine = order.items.find((i) => !i.customised)!.id;
  cleanup.push(async () => {
    await purgeShopper(db, customer.id);
    await db.variant.deleteMany({ where: { productId: { in: [plain.id, custom.id] } } });
    await db.product.deleteMany({ where: { id: { in: [plain.id, custom.id] } } });
    await db.weaver.delete({ where: { id: weaver.id } });
    await db.category.delete({ where: { id: category.id } });
  });
}

test.afterAll(async () => {
  for (const run of cleanup) await run();
  await removeShoppers(made);
});

test("tracks a mixed order, cancels the ready line, and refuses what must stay", async ({ page, browser }) => {
  const email = await registerShopper(page);
  made.push(email);
  await placeMixedOrder(email);

  await page.goto(`/account/orders/${orderId}`);
  await expect(page.getByRole("heading", { level: 2, name: "Track your order" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /^Expected by/ })).toBeVisible();
  await expect(page.getByText("Your made-to-order piece is being made.")).toBeVisible();
  await expect(page.getByText("Waiting for the stitched piece")).toBeVisible();
  await expect(page.getByText("Made to order · Cannot be cancelled")).toBeVisible();
  // Only the ready line offers cancel; both lines offer help, carrying the order and the line.
  await expect(page.getByRole("button", { name: "Cancel item" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Get help" })).toHaveCount(2);
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);

  // Keep my items leaves everything as it was.
  await page.getByRole("button", { name: "Cancel item" }).click();
  const dialog = page.getByRole("dialog", { name: "Confirm cancellation" });
  await expect(dialog).toContainText("Expected refund of ₹12,000");
  await dialog.getByRole("button", { name: "Keep my items" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Cancel item" })).toBeFocused();
  expect(await db.refundRequest.count({ where: { orderId } })).toBe(0);

  // Packing wins the race while the dialog is open: confirming is refused and nothing changes.
  await page.getByRole("button", { name: "Cancel item" }).click();
  await db.order.update({ where: { id: orderId }, data: { nextDueAt: new Date(Date.now() - 1000) } });
  await dialog.getByRole("button", { name: "Confirm cancellation" }).click();
  const refused = page.getByRole("dialog", { name: "Cancellation unavailable" });
  await expect(refused.getByRole("alert")).toContainText("Packing has started");
  await expect(refused.getByRole("button", { name: "Confirm cancellation" })).toHaveCount(0);
  expect(await db.refundRequest.count({ where: { orderId } })).toBe(0);
  await refused.getByRole("button", { name: "Keep my items" }).click();
  await db.order.update({ where: { id: orderId }, data: { nextDueAt: null } });
  await db.orderEvent.deleteMany({ where: { orderId, type: "PACKING_STARTED" } });

  // Confirm cancels once; the other line is untouched and the refund is shown as awaiting Finance.
  await page.reload();
  await page.getByRole("button", { name: "Cancel item" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Cancellation recorded" })).toBeVisible();
  await expect(page.getByText("Refund requested")).toBeVisible();
  await expect(page.getByText(/Finance has not confirmed it yet/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel item" })).toHaveCount(0);
  expect(await db.refundRequest.count({ where: { orderId } })).toBe(1);
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);

  // The order list and the picker; and another shopper cannot open it.
  await page.goto("/account/orders");
  await expect(page.getByRole("link", { name: "Track order" })).toHaveCount(1);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  made.push(await registerShopper(otherPage));
  await otherPage.goto(`/account/orders/${orderId}`);
  await expect(otherPage.getByRole("heading", { name: "We could not find that order" })).toBeVisible();
  await otherPage.goto("/account/orders");
  await expect(otherPage.getByRole("heading", { name: "You have no orders yet" })).toBeVisible();
  await other.close();
});

test("help carries the order for its owner only, and shows the questions to a guest", async ({ page, browser }) => {
  const email = await registerShopper(page);
  made.push(email);
  await placeMixedOrder(email);
  await page.goto(`/help?order=${orderId}&line=${readyLine}`);
  await expect(page.getByLabel("Select item")).toHaveValue(readyLine);
  await expect(page.getByText(/How can I help with your Test READY saree/)).toBeVisible();

  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await guestPage.goto(`/help?order=${orderId}&line=${readyLine}`);
  await expect(guestPage.getByLabel("Select order")).toHaveCount(0);
  await expect(guestPage.getByRole("link", { name: "Sign in for support" })).toBeVisible();
  await guestPage.getByText("Can I cancel an item?").click();
  await expect(guestPage.getByText(/until packing starts/)).toBeVisible();
  await guestPage.goto(`/account/orders/${orderId}`);
  await expect(guestPage).toHaveURL(/\/login/);
  await guest.close();
});
