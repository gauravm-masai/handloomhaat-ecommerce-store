// What the catalog workspace must not offer, and what its upload address refuses (J09).
// Read-only apart from two fictional staff accounts.
import { expect, test, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const stamp = Date.now();
const marker = `e2eint${stamp}`;
const PASSWORD = "Weave-Silk-2026";
const email = (who: string) => `${who}.${marker}@staff-test.invalid`;

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  for (const [who, code] of [["catalog", "catalog_manager"], ["support", "human_support"]] as const) {
    const role = await db.role.findUniqueOrThrow({ where: { code }, select: { id: true } });
    const user = await db.staffUser.create({ data: { name: `${who} Test`, email: email(who), emailVerified: true }, select: { id: true } });
    await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
    await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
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
  await expect(page.getByLabel("Staff email")).toHaveCount(0);
}

const upload = (page: Page, origin?: string) =>
  page.request.post("/api/internal/catalog/images", {
    headers: origin ? { origin } : {},
    multipart: { productId: "00000000-0000-4000-8000-000000000000", version: "1", photo: { name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("x") } },
  });

test("the upload address refuses strangers, other sites and other roles", async ({ page }) => {
  expect((await upload(page)).status()).toBe(401);
  await signIn(page, "support");
  expect((await upload(page)).status()).toBe(403);
  expect((await upload(page, "https://elsewhere.invalid")).status()).toBe(403);
});

test("the catalog workspace offers no bulk upload", async ({ page }, info) => {
  await signIn(page, "catalog");
  for (const address of ["products", "categories", "collections", "variants"]) {
    await page.goto(`/internal/catalog/${address}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /import|bulk|upload/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /import|bulk|upload/i })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`${address}.png`), animations: "disabled" });
  }
  // Neither address exists: staff are sent back to their own home page.
  for (const address of ["import", "bulk-upload"]) {
    await page.goto(`/internal/catalog/${address}`);
    await expect(page).toHaveURL(/\/internal\/catalog\/products$/);
  }

  await page.goto("/internal/catalog/products");
  await page.getByRole("link", { name: /^Edit / }).first().click();
  for (const tab of ["Variants & prices", "Personalisation"]) {
    await page.getByRole("tab", { name: tab }).click();
    await page.screenshot({ path: info.outputPath(`editor-${tab.split(" ")[0]!.toLowerCase()}.png`), animations: "disabled" });
  }
});
