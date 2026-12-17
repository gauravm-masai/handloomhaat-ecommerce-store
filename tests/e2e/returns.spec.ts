import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createSupabaseStorage } from "../../src/modules/media/storage";
import { purgeShopper, testDb } from "../support/db";
import { registerShopper, removeShoppers } from "../support/shopper";
import { purgeStaff } from "../support/staff";
import { hashPassword } from "better-auth/crypto";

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
    const attempt = await db.checkoutAttempt.create({ data: { customerId: customer.id, cartVersion: BigInt(daysAgo), quoteHash: `${tag}-${daysAgo}`, quoteJson: {}, status: "CONFIRMED", payments: { create: { reference: `e2e-pay-${tag}-${daysAgo}`, method: "UPI", amountPaise: 1_200_000n, outcome: "SUCCESS" } } } });
    const when = new Date(Date.now() - daysAgo * 86_400_000);
    const order = await db.order.create({
      data: {
        customerId: customer.id, checkoutAttemptId: attempt.id, status: "DELIVERED", confirmedAt: new Date(when.getTime() - 3_600_000), addressSnapshot: { delivery: address, billing: null }, policySnapshot: { gstBps: 1800 },
        promisedDate: when, totalPaise: 1_200_000n,
        items: { create: { lineNumber: 1, productId: product.id, sourceVariantId: product.variants[0].id, weaverId: weaver.id, productName: "Returns test saree", weaverName: "Test Weaver", weave: "Kanjeevaram", state: "Tamil Nadu", fabric: "Silk", productSnapshot: { sku: product.variants[0].sku, colour: "Maroon", size: "", imageKey: null }, configSnapshot: { stitching: null, customColour: null }, quantity: 1, unitPricePaise: 1_200_000n, paidPaise: 1_200_000n, unitAllocations: [{ basePaise: 1_200_000, stitchingPaise: 0, colourPaise: 0, discountPaise: 0, pointsPaise: 0, couponPaise: 0 }] } },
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

  await page.goto("/account/returns");
  await expect(page.getByRole("heading", { level: 2, name: "Returns & exchanges" })).toBeVisible();
  await expect(page.getByText(/Eligible through/)).toBeVisible();
  // Items past the window sit under a closed "Not eligible" summary until it is opened.
  await page.getByText(/^Not eligible \(1\)/).click();
  await expect(page.getByText(/The seven-day window has closed. Ask a support executive/)).toBeVisible();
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
  await page.goto(`/account/orders/${recent}`);
  await expect(page.getByRole("link", { name: "View request" })).toBeVisible();
});

test("a guest is asked to sign in, and another shopper sees none of it", async ({ page, browser }) => {
  await page.goto("/account/returns");
  await expect(page).toHaveURL(/\/login/);
  const email = await registerShopper(page);
  made.push(email);
  await deliveredOrders(email);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  made.push(await registerShopper(otherPage));
  await otherPage.goto("/account/returns");
  await expect(otherPage.getByRole("heading", { name: "Nothing to return yet" })).toBeVisible();
  await other.close();
});

test("a late claim waits for a support executive, who sees the order and approves it", async ({ page, browser }, info) => {
  // Staff screens are desktop only.
  test.skip(info.project.name !== "desktop", "desktop only");
  test.setTimeout(150_000);
  const marker = `e2ereview${Date.now()}`;
  const staffEmail = `nila.${marker}@staff-test.invalid`;
  const role = await db.role.findUniqueOrThrow({ where: { code: "human_support" }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: "Nila Test", email: staffEmail, emailVerified: true, roles: { create: { roleId: role.id } } }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword("Weave-Silk-2026") } });
  const email = await registerShopper(page);
  made.push(email);
  const { old, customerId } = await deliveredOrders(email);
  // Runs after the shopper's records are gone, also when the test fails.
  cleanup.push(() => purgeStaff(db, marker));

  await page.goto("/account/returns");
  await page.getByText(/^Not eligible \(1\)/).click();
  await page.getByRole("button", { name: "Ask for a review" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("The seven-day window has closed");
  await dialog.getByLabel("Reason").selectOption("DEFECTIVE");
  await dialog.getByRole("button", { name: "Review request" }).click();
  await dialog.getByRole("button", { name: "Confirm request" }).click();
  await expect(page.getByRole("heading", { level: 4, name: "Waiting for support review" })).toBeVisible();
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);

  const staff = await browser.newPage();
  await staff.goto("/internal");
  await staff.getByLabel("Staff email").fill(staffEmail);
  await staff.getByLabel("Password", { exact: true }).fill("Weave-Silk-2026");
  await staff.getByRole("button", { name: "Sign in" }).click();
  await expect(staff).toHaveURL(/\/internal\/support\/tickets$/);
  const noOverflow = async () => {
    for (const width of [1280, 1440]) {
      await staff.setViewportSize({ width, height: 900 });
      expect(await overflowOf(staff)).toBeLessThanOrEqual(0);
    }
  };
  for (const [link, heading] of [["Orders", "Orders"], ["Returns", "Returns"]]) {
    await staff.getByRole("link", { name: link, exact: true }).click();
    await expect(staff.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await noOverflow();
  }
  const request = await db.returnRequest.findFirstOrThrow({ where: { orderItem: { orderId: old } } });
  const order = await db.order.findUniqueOrThrow({ where: { id: old } });
  await staff.getByRole("link", { name: new RegExp(`HH-0*${order.orderNumber}$`) }).click();
  await expect(staff.getByText("Returns test saree").first()).toBeVisible();
  await expect(staff.getByRole("link", { name: /needs review/ })).toBeVisible();
  // Shipping is shown, never controlled.
  await expect(staff.getByRole("button", { name: /ship|pack|deliver/i })).toHaveCount(0);
  await noOverflow();
  await staff.getByRole("button", { name: /^Approve RET-/ }).click();
  await expect(staff.getByRole("button", { name: /^Approve RET-/ })).toHaveCount(0);
  expect((await db.returnRequest.findUniqueOrThrow({ where: { id: request.id } })).nextDueAt).not.toBeNull();
  await page.reload();
  await expect(page.getByRole("heading", { level: 4, name: "Waiting for support review" })).toHaveCount(0);
  await staff.close();
  await db.ticket.updateMany({ where: { customerId }, data: { ownerId: null } });
});

test("support asks Finance about a payment and requests a refund it cannot approve", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only");
  test.setTimeout(150_000);
  const marker = `e2efinance${Date.now()}`;
  const staffMember = async (who: string, code: string) => {
    const email = `${who}.${marker}@staff-test.invalid`;
    const role = await db.role.findUniqueOrThrow({ where: { code }, select: { id: true } });
    const user = await db.staffUser.create({ data: { name: `${who} test`, email, emailVerified: true, roles: { create: { roleId: role.id } } }, select: { id: true } });
    await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword("Weave-Silk-2026") } });
    const tab = await browser.newPage();
    await tab.goto("/internal");
    await tab.getByLabel("Staff email").fill(email);
    await tab.getByLabel("Password", { exact: true }).fill("Weave-Silk-2026");
    await tab.getByRole("button", { name: "Sign in" }).click();
    return tab;
  };
  const noOverflow = async (tab: import("@playwright/test").Page) => {
    for (const width of [1280, 1440]) {
      await tab.setViewportSize({ width, height: 900 });
      expect(await overflowOf(tab)).toBeLessThanOrEqual(0);
    }
  };

  const email = await registerShopper(page);
  made.push(email);
  const { recent, customerId } = await deliveredOrders(email);
  // Runs after the shopper's records are gone, also when the test fails.
  cleanup.push(() => purgeStaff(db, marker));
  // A cancelled line with no request yet, so there is something to ask Finance for.
  await db.orderItem.updateMany({ where: { orderId: recent }, data: { cancelledQuantity: 1 } });
  const sent = await page.request.post("/api/support/tickets", { multipart: { requestKey: `${marker}-1`, topic: "PAYMENT", text: `Money not back ${marker}`, orderId: recent } });
  expect(sent.ok()).toBe(true);

  const support = await staffMember("nila", "human_support");
  await expect(support).toHaveURL(/\/internal\/support\/tickets$/);
  await support.getByLabel("Search ticket, order, customer or subject").fill(marker);
  await support.getByRole("button", { name: "Apply" }).click();
  // Wait for the filtered page, or its late arrival undoes the next click.
  await expect(support).toHaveURL(new RegExp(marker));
  await support.getByRole("link", { name: `Money not back ${marker}` }).click();
  await support.getByRole("button", { name: "Take this ticket" }).click();
  await support.getByLabel("Question for Finance").fill(`Was it captured ${marker}`);
  await support.getByRole("button", { name: "Ask Finance" }).click();
  await expect(support.getByText(/Waiting for Finance since/)).toBeVisible();

  const finance = await staffMember("farah", "finance_manager");
  await expect(finance).toHaveURL(/\/internal\/finance\/refunds$/);
  await finance.getByRole("link", { name: "Payment enquiries" }).click();
  await expect(finance.getByText(`Was it captured ${marker}`)).toBeVisible();
  // Finance never sees the conversation.
  await expect(finance.getByRole("link", { name: "Support queue" })).toHaveCount(0);
  const code = (await db.ticket.findFirstOrThrow({ where: { customerId } })).ticketNumber;
  await finance.getByLabel(new RegExp(`Reason for .*${code}`)).fill("No capture on record");
  const card = finance.locator("div.flex-col", { hasText: `Was it captured ${marker}` }).last();
  await card.getByRole("button", { name: "Not confirmed" }).click();
  await expect(finance.getByText("Payment not confirmed: No capture on record")).toBeVisible();
  // The finding is found again by its ticket, among the answered ones.
  await finance.getByLabel("Search ticket, order, payment or customer").fill(`T-${String(code).padStart(6, "0")}`);
  await finance.getByLabel("Status").selectOption("ANSWERED");
  await finance.getByRole("button", { name: "Apply" }).click();
  await expect(finance).toHaveURL(/state=ANSWERED/);
  await expect(finance.getByText("1 enquiry · page 1 of 1")).toBeVisible();
  await noOverflow(finance);

  await support.reload();
  await expect(support.getByText("Payment not confirmed. No capture on record", { exact: true })).toBeVisible();
  await support.getByLabel("Reason for refunding Returns test saree").fill("Cancelled and not refunded");
  await support.getByRole("button", { name: "Request ₹12,000" }).click();
  await expect(support.getByText("Refund request on record: Pending review")).toBeVisible();
  await noOverflow(support);
  await support.getByRole("link", { name: "Refunds", exact: true }).click();
  await expect(support.getByRole("heading", { level: 1, name: "Refunds" })).toBeVisible();
  await expect(support.getByText("Cancelled and not refunded", { exact: false })).toBeVisible();
  await expect(support.getByRole("button", { name: /approve|process/i })).toHaveCount(0);
  await noOverflow(support);

  // Finance asks Support, and cannot approve until the answer is back.
  const refund = await db.refundRequest.findFirstOrThrow({ where: { order: { customerId } }, select: { id: true } });
  const refundCode = `RF-${refund.id.slice(0, 8).toUpperCase()}`;
  await finance.goto(`/internal/finance/refunds/${refund.id}`);
  const note = finance.getByLabel(/Private note/);
  await note.fill(`Was the line packed ${marker}`);
  await finance.getByRole("button", { name: "Ask Support" }).click();
  await expect(finance.getByText("Approval is held until Customer Support answers.")).toBeVisible();
  await expect(finance.getByRole("button", { name: "Approve refund" })).toBeDisabled();
  await support.reload();
  await support.getByLabel(`Answer for ${refundCode}`).fill("It was never packed");
  await support.locator("div.flex-col", { hasText: `Was the line packed ${marker}` }).last().getByRole("button", { name: "Send answer" }).click();
  await expect(support.getByText(`Was the line packed ${marker}`)).toHaveCount(0);

  // Approve, fail the payout, approve again and succeed.
  await finance.reload();
  await expect(finance.getByText("It was never packed")).toBeVisible();
  await note.fill("Cancellation confirmed");
  await finance.getByRole("button", { name: "Approve refund" }).click();
  await expect(finance.getByRole("heading", { name: "Payment simulator" })).toBeVisible();
  await noOverflow(finance);
  await finance.getByRole("button", { name: "Simulate failure" }).click();
  await expect(finance.getByText(/The last payout failed/)).toBeVisible();
  await note.fill("Retry");
  await finance.getByRole("button", { name: "Approve refund" }).click();
  await finance.getByRole("button", { name: "Simulate success" }).click();
  await expect(finance.getByRole("heading", { name: /Payment simulator|Decision/ })).toHaveCount(0);
  await expect(finance.getByText(/Payout REV-.*-2 · Success/)).toBeVisible();
  await noOverflow(finance);

  await page.goto(`/account/orders/${recent}`);
  await expect(page.getByText(`Refund reference ${refundCode}.`, { exact: false })).toBeVisible();
  await expect(page.getByText(/Payment reference REV-.*-2\./)).toBeVisible();
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);

  await support.close();
  await finance.close();
});
