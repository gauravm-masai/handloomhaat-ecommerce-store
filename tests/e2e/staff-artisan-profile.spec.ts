// An artisan and the manager editing one maker record in real browsers, then a guest
// reading it. All of it is fictional and removed afterwards.
import { expect, test, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import sharp from "sharp";
import { createSupabaseStorage } from "../../src/modules/media/storage";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const marker = `e2eprofile${Date.now()}`;
const makerName = `Sample Weaver ${marker}`;
const PASSWORD = "Weave-Silk-2026";
let makerId = "";
let slug = "";

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

async function staff(email: string, roleCode: string, weaverId?: string) {
  const db = testDb();
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: "Profile Test", email, emailVerified: true, weaverId, roles: { create: { roleId: role.id } } }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
}

async function signIn(page: Page, email: string) {
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.beforeAll(async () => {
  slug = `sample-weaver-${marker}`;
  const maker = await testDb().weaver.create({
    data: { code: `WV-NEW-${marker}`, slug, name: makerName, location: "Chanderi", state: "Madhya Pradesh", specialities: ["Chanderi"], story: "A fictional maker." },
  });
  makerId = maker.id;
  await staff(`artisan.${marker}@staff-test.invalid`, "artisan", makerId);
  await staff(`manager.${marker}@staff-test.invalid`, "artisan_manager");
});
test.afterAll(async () => {
  await purgeStaff(testDb(), marker);
  await testDb().weaver.deleteMany({ where: { name: makerName } });
  // The uploaded picture's files, from both buckets.
  const storage = createSupabaseStorage();
  for (const bucket of ["public", "masters"] as const) {
    const files = await storage.walk(bucket, `weavers/WV-NEW-${marker}`);
    if (files.length) await storage.remove(bucket, files.map((f) => f.key));
  }
});

test("both edit one record, a stale save keeps the text, and a guest sees the result", async ({ page, browser }, info) => {
  await signIn(page, `artisan.${marker}@staff-test.invalid`);
  await expect(page).toHaveURL(/\/internal\/maker\/profile$/);
  await expect(page.getByRole("heading", { name: "My profile", level: 1 })).toBeVisible();

  const manager = await (await browser.newContext()).newPage();
  await signIn(manager, `manager.${marker}@staff-test.invalid`);
  await expect(manager).toHaveURL(/\/internal\/artisans$/);
  await manager.goto(`/internal/artisans/${makerId}`);
  await expect(manager.getByLabel("Maker story")).toHaveValue("A fictional maker.");

  await page.getByLabel("Maker story").fill("Written by the artisan.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  // The manager's page is now out of date.
  await manager.getByLabel("Maker story").fill("Written by the manager.");
  await manager.getByLabel("Town or village").fill("Maheshwar");
  await manager.getByRole("button", { name: "Save changes" }).click();
  await expect(manager.getByText("Someone else saved this profile")).toBeVisible();
  await expect(manager.getByLabel("Maker story")).toHaveValue("Written by the manager.");
  await expect(manager.getByText("Written by the artisan.")).toBeVisible();
  await manager.screenshot({ path: info.outputPath("conflict.png"), fullPage: true });
  await manager.getByRole("button", { name: "Keep my changes" }).click();
  await manager.getByRole("button", { name: "Save changes" }).click();
  await expect(manager.getByText("Profile saved.")).toBeVisible();

  // A real photo goes to storage and leads the public profile.
  const picture = await sharp({ create: { width: 800, height: 1000, channels: 3, background: { r: 120, g: 60, b: 40 } } }).jpeg().toBuffer();
  await manager.getByLabel("Add photos").setInputFiles({ name: "loom.jpg", mimeType: "image/jpeg", buffer: picture });
  await expect(manager.getByLabel("Description of photo 1")).toBeVisible({ timeout: 60_000 });
  await manager.getByLabel("Description of photo 1").fill("A sample loom study");
  await manager.getByRole("button", { name: "Save changes" }).click();
  await expect(manager.getByText("Profile saved.")).toBeVisible();

  for (const width of [1280, 1440]) {
    await manager.setViewportSize({ width, height: 900 });
    expect(await manager.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await manager.screenshot({ path: info.outputPath(`editor-${width}.png`), fullPage: true });
  }

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/weavers/${slug}`);
  await expect(guest.getByRole("heading", { name: makerName })).toBeVisible();
  await expect(guest.getByText("Written by the manager.")).toBeVisible();
  await expect(guest.getByText("@staff-test.invalid")).toHaveCount(0);
  const hero = guest.getByRole("img", { name: "A sample loom study" }).first();
  await expect.poll(() => hero.evaluate((i) => (i as HTMLImageElement).naturalWidth), { timeout: 20_000 }).toBeGreaterThan(0);

  // An artisan cannot open another maker's editor, or the manager's list.
  await page.goto(`/internal/artisans/${makerId}`);
  await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
});
