// The Catalog Manager's product directory in a real browser. The staff member is
// fictional and removed afterwards; the catalogue is only read.
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const marker = `e2ecatalog${Date.now()}`;
const email = `ananya.${marker}@staff-test.invalid`;
const PASSWORD = "Weave-Silk-2026";

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  const role = await db.role.findUniqueOrThrow({ where: { code: "catalog_manager" }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: "Ananya Test", email, emailVerified: true }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
});
test.afterAll(async () => {
  await purgeStaff(testDb(), marker);
});

test("a Catalog Manager lands on products, filters them and is refused access management", async ({ page }, info) => {
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/internal\/catalog\/products$/);
  await expect(page.getByRole("heading", { name: "Products", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Staff accounts" })).toHaveCount(0);

  // The covers are real pictures, not broken addresses.
  const covers = page.locator("tbody img");
  await expect(covers).toHaveCount(6);
  await expect.poll(() => covers.evaluateAll((list) => list.every((i) => (i as HTMLImageElement).naturalWidth > 0)), { timeout: 20_000 }).toBe(true);

  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(`products-${width}.png`) });
  }

  await page.getByLabel("Weave").selectOption("Kanjeevaram");
  await expect(page).toHaveURL(/weave=Kanjeevaram/);
  await page.getByLabel("Fabric").selectOption("Silk");
  await expect(page).toHaveURL(/weave=Kanjeevaram&fabric=Silk/);
  for (const row of await page.locator("tbody tr").all()) await expect(row).toContainText("Kanjeevaram");

  // The filters live in the address, so a reload keeps them.
  await page.reload();
  await expect(page.getByLabel("Fabric")).toHaveValue("Silk");

  await page.getByLabel("Search name, code or SKU").fill("no-such-product-xyz");
  await expect(page.getByText("No products match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(6);
  await page.getByRole("button", { name: "Next ›" }).click();
  await expect(page).toHaveURL(/page=2/);

  await page.goto("/internal/access/staff");
  await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
});
