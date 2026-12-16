// The Artisan & Weaver Manager's directory and onboarding in a real browser. The staff
// member and the maker are fictional and removed afterwards.
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const marker = `e2eartisan${Date.now()}`;
const email = `meera.${marker}@staff-test.invalid`;
const makerName = `Sample Maker ${marker}`;
const PASSWORD = "Weave-Silk-2026";

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  const role = await db.role.findUniqueOrThrow({ where: { code: "artisan_manager" }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: "Meera Test", email, emailVerified: true }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
});
test.afterAll(async () => {
  await purgeStaff(testDb(), marker);
  await testDb().weaver.deleteMany({ where: { name: makerName } });
});

test("the manager lands on makers, adds one without a login and finds it again", async ({ page }, info) => {
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/internal\/artisans$/);
  await expect(page.getByRole("heading", { name: "Artisans & weavers", level: 1 })).toBeVisible();

  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(`artisans-${width}.png`) });
  }

  await page.getByRole("button", { name: "＋ Add artisan" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create profile" }).click();
  await expect(dialog.getByText("Enter a name of up to 64 characters.")).toBeVisible();

  await dialog.getByLabel("Full name").fill(makerName);
  await dialog.getByLabel("Town or village").fill("Chanderi");
  await dialog.getByLabel("State").selectOption("Madhya Pradesh");
  await dialog.getByLabel("Crafts and techniques").fill("Chanderi, Zari");
  await dialog.getByLabel("Maker story").fill("A fictional maker added by a browser test.");
  await page.screenshot({ path: info.outputPath("add-artisan.png") });
  await dialog.getByRole("button", { name: "Create profile" }).click();

  // The new record opens, with no login.
  await expect(dialog.getByRole("heading", { name: makerName })).toBeVisible();
  await expect(dialog.getByText("No login")).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByLabel("Search name, code, state, town or craft").fill(marker);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("tbody tr")).toContainText(makerName);
  await page.getByLabel("Search name, code, state, town or craft").fill("no-such-maker-xyz");
  await expect(page.getByText("No makers match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(6);
});
