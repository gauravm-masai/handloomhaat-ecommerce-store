// The Marketing & Loyalty Manager's workspace in a real browser. The staff member
// is fictional and removed afterwards, as is the campaign it creates.
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const marker = `e2emarketing${Date.now()}`;
const email = `meera.${marker}@staff-test.invalid`;
const PASSWORD = "Weave-Silk-2026";
const campaign = `Browser campaign ${marker}`;

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  const role = await db.role.findUniqueOrThrow({ where: { code: "marketing_manager" }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: "Meera Test", email, emailVerified: true }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
});
test.afterAll(async () => {
  await testDb().mailMessage.deleteMany({ where: { subject: `${campaign} at HandloomHaat` } });
  await testDb().campaign.deleteMany({ where: { name: campaign } });
  await purgeStaff(testDb(), marker);
});

test("a Marketing Manager lands on campaigns, opens every screen and runs a campaign", async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/internal\/marketing\/campaigns$/);

  for (const [link, heading] of [
    ["Storefront content", "Storefront content"],
    ["Offers & coupons", "Offers & coupons"],
    ["Members & points", "Members & points"],
    ["Loyalty rules", "Loyalty rules"],
    ["Reports", "Reports"],
    ["Campaigns", "Campaigns"],
  ]) {
    await page.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    }
    await page.screenshot({ path: info.outputPath(`${heading.replace(/\W+/g, "-")}.png`), fullPage: true });
  }

  await page.getByRole("button", { name: "＋ New campaign" }).click();
  await page.getByLabel("Campaign name").fill(campaign);
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByRole("button", { name: "Go live" }).click();
  await expect(page.getByRole("status")).toContainText("Campaign is live.");
  await page.getByRole("button", { name: `Deactivate ${campaign}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByRole("row", { name: new RegExp(campaign) })).toContainText("Inactive");
  await page.getByRole("button", { name: `Delete ${campaign}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("button", { name: campaign, exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "Offers & coupons", exact: true }).click();
  await page.getByRole("button", { name: "Test checkout" }).click();
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.getByRole("dialog").getByText(/^Total ₹/)).toBeVisible();

  await page.goto("/internal/access/staff");
  await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
});
