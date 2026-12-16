// SKUs and prices in a real browser, on a fictional draft that is removed afterwards.
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const stamp = Date.now();
const marker = `e2esku${stamp}`;
const email = `ananya.${marker}@staff-test.invalid`;
const PASSWORD = "Weave-Silk-2026";
const code = `TEST-SKU-${stamp}`;
const name = `Browser SKU piece ${stamp}`;

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  const role = await db.role.findUniqueOrThrow({ where: { code: "catalog_manager" }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: "Ananya Test", email, emailVerified: true }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
  await db.product.create({ data: { code, slug: code.toLowerCase(), name } });
});
test.afterAll(async () => {
  const db = testDb();
  await db.variant.deleteMany({ where: { product: { code } } });
  await db.product.deleteMany({ where: { code } });
  await purgeStaff(db, marker);
});

test("a SKU is added to a product, found in the SKU list and repriced", async ({ page }, info) => {
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.getByLabel("Search name, code or SKU").fill(code);
  await page.getByRole("link", { name: `Edit ${name}` }).click();
  await page.getByRole("tab", { name: "Variants & prices" }).click();
  await page.getByRole("button", { name: "＋ Add SKU" }).click();
  await page.getByLabel("SKU", { exact: true }).fill(`${code}-red`);
  await page.getByLabel("Colour", { exact: true }).fill("Red");
  await page.getByLabel("Base price (₹)").fill("0");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Enter a price above zero");
  await page.getByLabel("Base price (₹)").fill("4250");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  // Saving again must not add the SKU a second time.
  await page.getByLabel("Base price (₹)").fill("4300");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();

  await page.getByRole("link", { name: "Variants & prices" }).click();
  await page.getByLabel("Search name, code or SKU").fill(`${code}-RED`);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody tr")).toContainText("₹4,300");
  await page.screenshot({ path: info.outputPath("variants.png") });
  await page.getByRole("link", { name: `Edit ${code}-RED` }).click();
  await expect(page.getByRole("tab", { name: "Variants & prices" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("link", { name: "‹ Back to Products" }).click();
  await expect(page).toHaveURL(/\/internal\/catalog\/variants\?q=/);
});
