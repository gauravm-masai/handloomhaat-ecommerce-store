// The product editor in a real browser: a draft from a name, two photos, the cover and a
// preview. It uploads to development storage and removes what it uploaded.
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import sharp from "sharp";
import { createSupabaseStorage } from "../../src/modules/media/storage";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const stamp = Date.now();
const marker = `e2eeditor${stamp}`;
const email = `ananya.${marker}@staff-test.invalid`;
const PASSWORD = "Weave-Silk-2026";
const name = `Browser draft ${stamp}`;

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
  const db = testDb();
  const made = await db.product.findFirst({ where: { name }, select: { id: true, code: true } });
  if (made) {
    const storage = createSupabaseStorage();
    for (const bucket of ["public", "masters"] as const) {
      const files = await storage.walk(bucket, `products/${made.code}`);
      if (files.length) await storage.remove(bucket, files.map((f) => f.key));
    }
    await db.product.delete({ where: { id: made.id } });
  }
  await purgeStaff(db, marker);
});

const picture = async (label: string, green: number) => ({
  name: `${label}.jpg`,
  mimeType: "image/jpeg",
  buffer: await sharp({ create: { width: 800, height: 1000, channels: 3, background: { r: 90, g: green, b: 60 } } }).jpeg().toBuffer(),
});

test("a draft is saved from a name, gets photos and a cover, and is previewed", async ({ page }, info) => {
  // Two photos are resized and uploaded to remote storage.
  test.setTimeout(240_000);
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "＋ Add product" }).click();

  await page.getByLabel("Product name").fill(name);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/internal\/catalog\/products\/[0-9a-f-]{36}/);
  await expect(page.getByText("No weaver is linked.")).toBeVisible();

  // Unsaved words stay while moving between tabs.
  await page.getByLabel("Weave").fill("Jamdani");
  await page.getByRole("tab", { name: "Images" }).click();
  await page.getByLabel("Add photos").setInputFiles([await picture("first", 40), await picture("second", 160)]);
  await expect(page.getByLabel("Description of photo 2")).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Set photo 2 as cover" }).click();
  await page.getByRole("button", { name: "Move photo 1 down" }).click();
  await page.getByRole("tab", { name: "Details" }).click();
  await expect(page.getByLabel("Weave")).toHaveValue("Jamdani");

  // Leaving with changes asks first.
  page.once("dialog", (dialog) => void dialog.dismiss());
  await page.getByRole("link", { name: "‹ Back to Products" }).click();
  await expect(page).toHaveURL(/[0-9a-f-]{36}/);

  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Weave")).toHaveValue("Jamdani");
  await expect(page.getByRole("tab", { name: "Images" })).toBeVisible();
  await page.getByRole("tab", { name: "Images" }).click();
  await expect(page.getByText("✓ Cover")).toBeVisible();
  await page.screenshot({ path: info.outputPath("editor.png"), fullPage: true });

  await page.getByRole("link", { name: "Preview" }).click();
  await expect(page.getByText("Needed before publishing:")).toContainText("Linked weaver");
  await expect(page.getByRole("heading", { name: "Product page" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("preview.png"), fullPage: true });
});
