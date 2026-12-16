// Publish and withdraw in a real browser, on a fictional product that is removed
// afterwards. It borrows an existing photo record; no files are changed.
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const stamp = Date.now();
const marker = `e2epub${stamp}`;
const email = `ananya.${marker}@staff-test.invalid`;
const PASSWORD = "Weave-Silk-2026";
const code = `TEST-PUB-${stamp}`;
const slug = code.toLowerCase();
const name = `Browser publish piece ${stamp}`;

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  const role = await db.role.findUniqueOrThrow({ where: { code: "catalog_manager" }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: "Ananya Test", email, emailVerified: true }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
  // Complete except for a SKU, so there is one thing to fix.
  const like = await db.product.findFirstOrThrow({
    where: { status: "PUBLISHED", memberOnly: false, weaverId: { not: null }, images: { some: {} } },
    orderBy: { code: "desc" },
    select: { categoryId: true, weaverId: true, weave: true, state: true, fabric: true, images: { take: 1, orderBy: { position: "asc" } } },
  });
  const { images, ...facts } = like;
  const photo: Record<string, unknown> = { ...images[0] };
  for (const key of ["id", "productId", "variantId", "createdAt", "updatedAt"]) delete photo[key];
  await db.product.create({ data: { ...facts, code, slug, name, images: { create: photo as never } } });
});
test.afterAll(async () => {
  const db = testDb();
  await db.productImage.deleteMany({ where: { product: { code } } });
  await db.variant.deleteMany({ where: { product: { code } } });
  await db.product.deleteMany({ where: { code } });
  await purgeStaff(db, marker);
});

test("a product is completed, published, then withdrawn", async ({ page, context }, info) => {
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Search name, code or SKU").fill(code);
  await page.getByRole("link", { name: `Edit ${name}` }).click();

  const publish = page.getByRole("button", { name: "Publish", exact: true });
  await expect(publish).toBeDisabled();
  await page.screenshot({ path: info.outputPath("blocked.png") });
  await page.getByRole("button", { name: "A priced SKU" }).click();
  await expect(page.getByRole("tab", { name: "Variants & prices" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "＋ Add SKU" }).click();
  await page.getByLabel("SKU", { exact: true }).fill(code);
  await page.getByLabel("Base price (₹)").fill("4200");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();

  await publish.click();
  await expect(page.getByRole("status").filter({ hasText: "Published." })).toBeVisible();
  const store = await context.newPage();
  await store.goto(`/products/${slug}`);
  await expect(store.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("leaves the store at once");
  await page.getByRole("button", { name: "Withdraw product" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Withdrawn." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Republish" })).toBeEnabled();
  await store.reload();
  await expect(store.getByRole("heading", { level: 1, name })).toHaveCount(0);
});
