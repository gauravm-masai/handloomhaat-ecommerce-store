// The Finance Manager's read-only journey in a real browser: sign in, open each
// finance page, filter the refund queue, and be refused as a support executive.
// Both people are fictional and removed. It reads whatever refunds already exist.
import { expect, test, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const marker = `e2efinance${Date.now()}`;
const PASSWORD = "Weave-Silk-2026";
const email = (who: string) => `${who}.${marker}@staff-test.invalid`;

// The agreed scope for staff screens is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  for (const [who, code] of [["kabir", "finance_manager"], ["nila", "human_support"]]) {
    const role = await db.role.findUniqueOrThrow({ where: { code }, select: { id: true } });
    const user = await db.staffUser.create({ data: { name: `${who} Test`, email: email(who), emailVerified: true, roles: { create: { roleId: role.id } } }, select: { id: true } });
    await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
  }
});

test.afterAll(async () => {
  await purgeStaff(testDb(), marker);
});

async function signIn(page: Page, who: string) {
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email(who));
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function noOverflow(page: Page) {
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
}

test("the Finance Manager reads the queue and records; support is refused", async ({ page, browser }) => {
  test.setTimeout(150_000);
  await signIn(page, "kabir");
  await expect(page).toHaveURL(/\/internal\/finance\/refunds$/);
  await expect(page.getByRole("heading", { name: "Refund requests" })).toBeVisible();
  await noOverflow(page);

  await page.getByRole("navigation", { name: "Requests by status" }).getByRole("link", { name: /Pending review/ }).click();
  await expect(page).toHaveURL(/status=PENDING_REVIEW/);
  const first = page.locator('tbody a[href^="/internal/finance/refunds/"]').first();
  if (await first.count()) {
    await first.click();
    await expect(page.getByRole("heading", { name: "Balances by source" })).toBeVisible();
    await noOverflow(page);
  }

  for (const [tab, heading] of [["Payment enquiries", "Payment enquiries"], ["Payment attempts", "Payment attempts"], ["Invoices", "Invoices"]]) {
    await page.getByRole("navigation", { name: "Finance" }).getByRole("link", { name: tab }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await noOverflow(page);
  }
  const invoice = page.locator('tbody a[href^="/internal/finance/invoices/"]').first();
  if (await invoice.count()) {
    await invoice.click();
    await expect(page.getByRole("button", { name: /print/i })).toBeVisible();
    await noOverflow(page);
  }

  // Read only here: saving would change prices for every test running beside this one.
  await page.getByRole("navigation", { name: "Finance" }).getByRole("link", { name: "Financial settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Financial settings" })).toBeVisible();
  await page.getByLabel("GST included in prices (%)").fill("18");
  await page.getByLabel("Stitching charge (% of the saree price)").fill("10");
  await page.getByLabel("Smallest stitching charge (₹)").fill("799");
  await page.getByLabel("Custom colour charge (% of the saree price)").fill("25");
  await expect(page.getByRole("row", { name: "₹1,180 ₹180 ₹799 ₹295" })).toBeVisible();
  await expect(page.getByRole("row", { name: /^₹10,000 .* ₹1,000 ₹2,500$/ })).toBeVisible();
  await page.getByLabel("GST included in prices (%)").fill("99");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nothing was saved" })).toBeVisible();
  await noOverflow(page);

  const other = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await signIn(other, "nila");
  await expect(other).toHaveURL(/\/internal\/support\/tickets$/);
  await other.goto("/internal/finance/invoices");
  await expect(other.getByRole("heading", { name: "Access denied" })).toBeVisible();
});
