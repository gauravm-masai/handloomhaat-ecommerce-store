import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createSupabaseStorage } from "../../src/modules/media/storage";
import { purgeShopper, testDb } from "../support/db";
import { registerShopper, removeShoppers } from "../support/shopper";

// Two delivered lines are written straight into the database: one delivered a day
// ago, one nine days ago. The request dialog, a refused photo that keeps the
// form, the accepted photo, and the closed window are then checked in the browser.
const db = testDb();
const made: string[] = [];
const cleanup: (() => Promise<void>)[] = [];
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const overflowOf = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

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
    const keys = (await db.returnEvidence.findMany({ where: { returnRequest: { orderItem: { order: { customerId: customer.id } } } }, select: { objectKey: true } })).map((e) => e.objectKey);
    if (keys.length) await createSupabaseStorage().remove("masters", keys);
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

test("requests a return with a photo, keeps the form when a photo is refused, and closes the window after seven days", async ({ page }) => {
  const email = await registerShopper(page);
  made.push(email);
  const { recent, customerId } = await deliveredOrders(email);

  await page.goto("/returns");
  await expect(page.getByRole("heading", { level: 1, name: "Returns & exchanges" })).toBeVisible();
  await expect(page.getByText(/Eligible through/)).toBeVisible();
  await expect(page.getByText(/The seven-day window has closed/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Start request" })).toHaveCount(1);
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Start request" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Reason").selectOption("DAMAGED");
  await dialog.getByLabel("Details").fill("A tear near the pallu");
  // Damage needs a photo.
  await dialog.getByRole("button", { name: "Review request" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Add a photo");

  // A text file dressed as a picture passes the browser's check and is refused by the server, which reads the bytes.
  await dialog.getByLabel("Evidence photo").setInputFiles({ name: "damage.png", mimeType: "image/png", buffer: Buffer.from("this is not a picture") });
  await dialog.getByRole("button", { name: "Review request" }).click();
  await expect(dialog.getByRole("heading", { name: "Confirm request" })).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm request" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Choose a JPG, PNG or WebP photo");
  await expect(dialog.getByLabel("Details")).toHaveValue("A tear near the pallu");
  expect(await db.returnRequest.count({ where: { orderItem: { order: { customerId } } } })).toBe(0);

  await dialog.getByLabel("Evidence photo").setInputFiles({ name: "damage.png", mimeType: "image/png", buffer: PNG });
  await dialog.getByRole("button", { name: "Review request" }).click();
  await expect(dialog).toContainText("Expected refund ₹12,000");
  await dialog.getByRole("button", { name: "Confirm request" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Request RET-[0-9A-F]{6} confirmed/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 4, name: "Pickup scheduled" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start request" })).toHaveCount(0);

  const saved = await db.returnRequest.findFirstOrThrow({ where: { orderItem: { orderId: recent } }, include: { evidence: true } });
  expect(saved).toMatchObject({ reason: "DAMAGED", remedy: "REFUND", note: "A tear near the pallu" });
  expect(saved.evidence).toHaveLength(1);
  expect(saved.evidence[0].objectKey.startsWith(`returns/${customerId}/`)).toBe(true);
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);

  // The order page now points at the request instead of offering a new one.
  await page.goto(`/orders/${recent}`);
  await expect(page.getByRole("link", { name: "View request" })).toBeVisible();
});

test("a guest is asked to sign in, and another shopper sees none of it", async ({ page, browser }) => {
  await page.goto("/returns");
  await expect(page).toHaveURL(/\/login/);
  const email = await registerShopper(page);
  made.push(email);
  await deliveredOrders(email);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  made.push(await registerShopper(otherPage));
  await otherPage.goto("/returns");
  await expect(otherPage.getByRole("heading", { name: "Nothing to return yet" })).toBeVisible();
  await other.close();
});
