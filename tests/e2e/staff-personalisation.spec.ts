// Personalisation in a real browser: the staff tab on a fictional draft that is removed
// afterwards, and a shopper choosing a shade on a published product.
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import sharp from "sharp";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const stamp = Date.now();
const marker = `e2eper${stamp}`;
const email = `ananya.${marker}@staff-test.invalid`;
const PASSWORD = "Weave-Silk-2026";
const code = `TEST-PER-${stamp}`;
const name = `Browser personalisation saree ${stamp}`;

test.describe("staff", () => {
  // The agreed scope for staff screens is desktop.
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

  test.beforeAll(async () => {
    const db = testDb();
    const role = await db.role.findUniqueOrThrow({ where: { code: "catalog_manager" }, select: { id: true } });
    const user = await db.staffUser.create({ data: { name: "Ananya Test", email, emailVerified: true }, select: { id: true } });
    await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
    await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
    await db.product.create({ data: { code, slug: code.toLowerCase(), name, productType: "saree", variants: { create: { sku: code, pricePaise: 1_000_000n } } } });
  });
  test.afterAll(async () => {
    const db = testDb();
    await db.variant.deleteMany({ where: { product: { code } } });
    await db.product.deleteMany({ where: { code } });
    await purgeStaff(db, marker);
  });

  test("stitching choices and custom colour are set and kept", async ({ page }, info) => {
    await page.goto("/internal");
    await page.getByLabel("Staff email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();

    await page.getByLabel("Search name, code or SKU").fill(code);
    await page.getByRole("link", { name: `Edit ${name}` }).click();
    await page.getByRole("tab", { name: "Personalisation" }).click();
    await page.getByLabel("Offer a custom colour").check();
    await page.getByLabel("Offer blouse stitching").check();
    await expect(page.getByRole("row", { name: /^Both/ })).toContainText("27 days");
    await expect(page.getByRole("row", { name: /^Both/ })).toContainText("₹13,500");

    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("add at least one choice");
    for (const [one, many, value] of [["design", "Blouse designs", "Princess cut"], ["neckline", "Necklines", "Round"], ["sleeve", "Sleeves", "Elbow"], ["lining", "Linings", "Cotton"]]) {
      await page.getByRole("button", { name: `+ Add ${one}` }).click();
      await page.getByLabel(`${many}, choice 1`).fill(value);
    }
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    await page.screenshot({ path: info.outputPath("personalisation.png"), fullPage: true });

    await page.reload();
    await page.getByRole("tab", { name: "Personalisation" }).click();
    await expect(page.getByLabel("Necklines, choice 1")).toHaveValue("Round");
    await expect(page.getByLabel("Offer a custom colour")).toBeChecked();
  });
});

test("a shopper picks a shade or matches it from a photo", async ({ page }, info) => {
  const product = await testDb().product.findFirstOrThrow({
    where: { status: "PUBLISHED", memberOnly: false, customColourAllowed: true },
    orderBy: { code: "asc" },
    select: { slug: true },
  });
  await page.goto(`/products/${product.slug}`);
  await page.getByLabel(/custom colour/i).first().check();
  await page.getByLabel("Or pick any shade").fill("#336699");
  await expect(page.getByText("Your shade: #336699")).toBeVisible();

  await page.getByLabel("Or match the colour in a photo").setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(page.getByText("We could not read that photo.")).toBeVisible();
  const red = await sharp({ create: { width: 40, height: 40, channels: 3, background: { r: 200, g: 16, b: 32 } } }).png().toBuffer();
  await page.getByLabel("Or match the colour in a photo").setInputFiles({ name: "red.png", mimeType: "image/png", buffer: red });
  await expect(page.getByText("Your shade: #c81020")).toBeVisible();
  // The project's desktop width is 1440.
  if ((page.viewportSize()?.width ?? 0) > 1000) await page.setViewportSize({ width: 1440, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath("shade.png"), fullPage: true });
});
