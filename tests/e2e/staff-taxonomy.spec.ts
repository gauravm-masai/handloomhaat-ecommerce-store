// Categories and collections in a real browser. It works on its own fictional product,
// so no real product is moved, and removes everything it made.
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const stamp = Date.now();
const marker = `e2etax${stamp}`;
const email = `ananya.${marker}@staff-test.invalid`;
const PASSWORD = "Weave-Silk-2026";
const productName = `Browser test piece ${stamp}`;
const categoryName = `Browser category ${stamp}`;
const collectionName = `Browser edit ${stamp}`;

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  const role = await db.role.findUniqueOrThrow({ where: { code: "catalog_manager" }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: "Ananya Test", email, emailVerified: true }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
  // The database accepts a published product only when it is complete. With no SKU, the store never lists it.
  const home = await db.category.create({ data: { name: `Browser home ${stamp}`, slug: `browser-home-${stamp}` }, select: { id: true } });
  const weaver = await db.weaver.findFirstOrThrow({ select: { id: true } });
  await db.product.create({
    data: { code: `TEST-E2E-${stamp}`, slug: `test-e2e-${stamp}`, name: productName, status: "PUBLISHED", categoryId: home.id, weaverId: weaver.id, weave: "Jamdani", state: "West Bengal", fabric: "Cotton" },
  });
});
test.afterAll(async () => {
  const db = testDb();
  await db.collection.deleteMany({ where: { name: collectionName } });
  await db.product.deleteMany({ where: { code: `TEST-E2E-${stamp}` } });
  await db.category.deleteMany({ where: { name: { in: [categoryName, `Browser home ${stamp}`] } } });
  await purgeStaff(db, marker);
});

test("a Catalog Manager creates a category and a collection, then removes the collection", async ({ page }, info) => {
  const dialog = page.getByRole("dialog");
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/internal\/catalog\/products$/);

  await page.getByRole("link", { name: "Categories" }).click();
  await page.getByRole("button", { name: "＋ Add category" }).click();
  await dialog.getByLabel("Name", { exact: true }).fill(categoryName);
  await expect(dialog.getByRole("button", { name: "Create category" })).toBeDisabled();
  await dialog.getByLabel(/Search: Products/).fill(productName);
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Create category" }).click();
  await expect(dialog).toHaveCount(0);
  const row = page.getByRole("row", { name: categoryName });
  await expect(row).toContainText("1 product");
  await page.screenshot({ path: info.outputPath("categories.png") });

  await page.getByRole("link", { name: "Collections" }).click();
  await page.getByRole("button", { name: "＋ Add collection" }).click();
  await dialog.getByLabel("Name", { exact: true }).fill(collectionName);
  await dialog.getByLabel("Search: Included products").fill(productName);
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Create collection" }).click();
  await expect(page.getByRole("row", { name: collectionName })).toContainText("1 product");
  await page.screenshot({ path: info.outputPath("collections.png") });

  await page.getByRole("button", { name: `Manage ${collectionName}` }).click();
  await dialog.getByRole("button", { name: "Remove collection" }).click();
  await dialog.getByRole("button", { name: "Remove collection" }).click();
  await expect(page.getByRole("row", { name: collectionName })).toHaveCount(0);
});
