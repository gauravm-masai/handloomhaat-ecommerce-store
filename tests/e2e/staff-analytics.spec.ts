// The Business Owner's journey in a real browser: sign in, change the period,
// open a figure and be refused as an access administrator. Both people are
// fictional and removed. It reads whatever records already exist.
import { expect, test, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const marker = `e2eanalytics${Date.now()}${Math.floor(Math.random() * 1e6)}`;
const PASSWORD = "Weave-Silk-2026";
const email = (who: string) => `${who}.${marker}@staff-test.invalid`;

// The agreed scope for staff screens is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  for (const [who, code] of [["owner", "business_owner"], ["admin", "access_admin"]]) {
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

test("the Business Owner reads the overview; an access administrator is refused", async ({ page, browser }) => {
  test.setTimeout(150_000);
  await signIn(page, "owner");
  await expect(page).toHaveURL(/\/internal\/analytics$/);
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  for (const label of ["Booked sales", "Net collections", "Confirmed orders", "Average order value", "Completed refunds", "Open tickets"]) {
    await expect(page.getByRole("link", { name: new RegExp(`^${label} .*Open daily figures`) })).toBeVisible();
  }
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath("overview.png"), fullPage: true });

  await page.getByRole("link", { name: "7 days" }).click();
  await expect(page).toHaveURL(/days=7/);
  await page.getByRole("link", { name: /^Booked sales .*Open daily figures/ }).click();
  await expect(page).toHaveURL(/\/internal\/analytics\/booked\?days=7$/);
  await expect(page.locator("tbody tr")).toHaveCount(7);
  await noOverflow(page);
  await page.getByRole("link", { name: "← Back to overview" }).click();
  await expect(page).toHaveURL(/\/internal\/analytics\?days=7$/);

  await page.getByRole("navigation", { name: "Business analytics" }).getByRole("link", { name: "Sales & orders" }).click();
  await expect(page).toHaveURL(/\/internal\/analytics\/sales\?days=7$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sales & orders" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Daily bookings" }).locator("tbody tr")).toHaveCount(7);
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath("sales.png"), fullPage: true });

  await page.getByRole("navigation", { name: "Business analytics" }).getByRole("link", { name: "Products & crafts" }).click();
  await expect(page).toHaveURL(/\/internal\/analytics\/products\?days=7$/);
  await expect(page.getByRole("heading", { level: 1, name: "Products & crafts" })).toBeVisible();
  await page.getByLabel("Rank by").selectOption("value");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/days=7.*sort=value/);
  await page.getByRole("link", { name: "30 days" }).click();
  await expect(page).toHaveURL(/\/products\?sort=value$/);
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath("products.png"), fullPage: true });

  await page.getByRole("navigation", { name: "Business analytics" }).getByRole("link", { name: "Artisan production" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Artisan production" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Production stages" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Delivery performance" })).toBeVisible();
  await expect(page.getByText("Coming soon")).toHaveCount(0);
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath("artisans.png"), fullPage: true });

  await page.getByRole("navigation", { name: "Business analytics" }).getByRole("link", { name: "Payments & refunds" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Payments & refunds" })).toBeVisible();
  await expect(page.getByRole("button", { name: /approve|decline/i })).toHaveCount(0);
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath("finance.png"), fullPage: true });

  await page.getByRole("navigation", { name: "Business analytics" }).getByRole("link", { name: "Marketing & loyalty" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Marketing & loyalty" })).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath("marketing.png"), fullPage: true });

  await page.getByRole("navigation", { name: "Business analytics" }).getByRole("link", { name: "Customer support" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Customer support" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: /T-\d+/ })).toHaveCount(0);
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath("support.png"), fullPage: true });

  await page.getByRole("navigation", { name: "Business analytics" }).getByRole("link", { name: "Customers & funnel" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Customers & funnel" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Visits reaching each step, in order" }).locator("tbody tr")).toHaveCount(4);
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath("customers.png"), fullPage: true });

  await page.getByLabel("From").fill("2019-03-05");
  await page.getByLabel("Through").fill("2019-03-01");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "after the end date" })).toBeVisible();

  const other = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await signIn(other, "admin");
  await expect(other).toHaveURL(/\/internal\/access\/staff$/);
  for (const path of ["/internal/analytics", "/internal/analytics/booked", "/internal/analytics/sales", "/internal/analytics/customers", "/internal/analytics/products", "/internal/analytics/artisans", "/internal/analytics/finance", "/internal/analytics/marketing", "/internal/analytics/support"]) {
    await other.goto(path);
    await expect(other.getByRole("heading", { name: "Access denied" })).toBeVisible();
  }
});

test("a guest's product view is counted against an anonymous cookie", async ({ page, context }) => {
  const db = testDb();
  const product = await db.product.findFirstOrThrow({ where: { status: "PUBLISHED", memberOnly: false }, select: { slug: true } });
  const counted = page.waitForResponse((r) => r.url().endsWith("/api/funnel"));
  await page.goto(`/products/${product.slug}`);
  expect((await counted).status()).toBe(204);
  const cookie = (await context.cookies()).find((c) => c.name === "hh_visitor");
  expect(cookie?.httpOnly).toBe(true);
  const rows = await db.funnelEvent.findMany({ where: { visitorId: cookie!.value }, select: { step: true } });
  expect(rows).toEqual([{ step: "PRODUCT_VIEW" }]);
  await db.funnelEvent.deleteMany({ where: { visitorId: cookie!.value } });

  await page.getByRole("link", { name: "Privacy notice" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy notice" })).toBeVisible();
  await expect(page.getByText("visitor cookie holds a random number")).toBeVisible();
});
