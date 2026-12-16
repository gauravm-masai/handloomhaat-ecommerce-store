// An artisan answering and finishing a job in a real browser, then the manager reading it.
// All of it is fictional and removed afterwards.
import { expect, test, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { makeJob, makeMaker, makePiece, purgeCatalogue } from "../support/catalogue";
import { purgeShopper, testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const marker = `e2ejobs${Date.now()}`;
const PASSWORD = "Weave-Silk-2026";
const email = (who: string) => `${who}.${marker}@staff-test.invalid`;
let shopper = "";

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

async function staff(who: string, name: string, roleCode: string, weaverId?: string) {
  const db = testDb();
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name, email: email(who), emailVerified: true, weaverId, roles: { create: { roleId: role.id } } }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
}

test.beforeAll(async () => {
  const db = testDb();
  const maker = await makeMaker(db, marker, "first");
  const piece = await makePiece(db, marker, "live", "PUBLISHED", maker.id);
  shopper = await makeJob(db, marker, piece, maker.id);
  await staff("artisan", "Kavya Test", "artisan", maker.id);
  await staff("manager", "Meera Test", "artisan_manager");
});
test.afterAll(async () => {
  const db = testDb();
  await purgeShopper(db, shopper);
  await db.customer.deleteMany({ where: { id: shopper } });
  await purgeStaff(db, marker);
  await purgeCatalogue(db, marker);
});

async function signIn(page: Page, who: string) {
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email(who));
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("the artisan answers their job and the manager sees it", async ({ page, browser }, info) => {
  await signIn(page, "artisan");
  await page.getByRole("link", { name: "My work" }).click();
  await expect(page.getByRole("heading", { name: "My work", level: 1 })).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: /^Open JOB-/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Princess cut");
  await expect(dialog.getByRole("region", { name: "Measurements" })).toContainText("30.25");
  // The labels are the shopper's own, not blanks.
  for (const label of await dialog.locator("dt").all()) await expect(label).not.toBeEmpty();
  await page.screenshot({ path: info.outputPath("job.png") });
  await dialog.getByLabel("Maker’s response (optional)").fill("Starting on Monday.");
  await dialog.getByRole("button", { name: "Save response" }).click();
  await expect(page.getByText(/^Response saved on JOB-/)).toBeVisible();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: /^Open JOB-/ }).click();
  await dialog.getByRole("button", { name: "Mark ready" }).click();
  await expect(dialog).toContainText("quantity 1? This is recorded as Kavya Test");
  await page.screenshot({ path: info.outputPath("confirm-ready.png") });
  await dialog.getByRole("button", { name: "Confirm ready" }).click();
  // Nothing but made-to-order work on this order, so there is no wait.
  await expect(page.getByText(/is ready\. Packing now starts automatically\./)).toBeVisible();
  await expect(page.locator("tbody tr")).toContainText("Ready");

  // A sample entry for that job, as the demo helper would add.
  const job = await testDb().productionJob.findFirstOrThrow({ where: { orderItem: { order: { customerId: shopper } } }, select: { id: true, weaverId: true, orderItemId: true } });
  await testDb().earningEntry.create({ data: { weaverId: job.weaverId, orderItemId: job.orderItemId, eventKey: `test:${marker}`, amountPaise: 75_000n, entryDate: new Date() } });
  await page.getByRole("link", { name: "My earnings" }).click();
  await expect(page.getByRole("heading", { name: "My earnings", level: 1 })).toBeVisible();
  await expect(page.locator("tbody tr")).toContainText("Pending");
  await expect(page.locator("dl")).toContainText("₹750");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath("earnings.png") });

  // The manager's pages are not theirs.
  await page.goto("/internal/artisans/jobs");
  await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();

  const manager = await (await browser.newContext()).newPage();
  await signIn(manager, "manager");
  await manager.getByRole("link", { name: "Production jobs" }).click();
  await manager.getByLabel("Search item or job number").fill(marker);
  await expect(manager.locator("tbody tr")).toHaveCount(1);
  await manager.getByRole("button", { name: /^Open JOB-/ }).click();
  await expect(manager.getByRole("dialog")).toContainText("Starting on Monday.");
  await expect(manager.getByRole("dialog")).toContainText("Recorded by Kavya Test");
  await expect(manager.getByRole("dialog")).toContainText("Marked ready by Kavya Test");
  await expect(manager.getByRole("dialog").getByRole("button", { name: "Mark ready" })).toHaveCount(0);
  await manager.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  for (const width of [1280, 1440]) {
    await manager.setViewportSize({ width, height: 900 });
    expect(await manager.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await manager.screenshot({ path: info.outputPath(`jobs-${width}.png`) });
  }
});
