// The manager crediting pieces to makers in a real browser, then a guest reading the
// passport. All of it is fictional and removed afterwards.
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { makeMaker, makePiece, purgeCatalogue } from "../support/catalogue";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const marker = `e2elinks${Date.now()}`;
const email = `meera.${marker}@staff-test.invalid`;
const PASSWORD = "Weave-Silk-2026";
let liveSlug = "";

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  const role = await db.role.findUniqueOrThrow({ where: { code: "artisan_manager" }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: "Meera Test", email, emailVerified: true, roles: { create: { roleId: role.id } } }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
  const first = await makeMaker(db, marker, "first");
  await makeMaker(db, marker, "second");
  liveSlug = (await makePiece(db, marker, "live", "PUBLISHED", first.id)).slug;
  await makePiece(db, marker, "draft", "DRAFT", null);
});
test.afterAll(async () => {
  await purgeCatalogue(testDb(), marker);
  await purgeStaff(testDb(), marker);
});

test("link a draft, correct a live link and read the passport signed out", async ({ page, browser }, info) => {
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Product links" }).click();
  await expect(page.getByRole("heading", { name: "Product links", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Product links" })).toHaveAttribute("aria-current", "page");

  await page.getByLabel("Search product, code or maker").fill(marker);
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page.getByLabel("Maker link").selectOption("unlinked");
  await expect(page.locator("tbody tr")).toHaveCount(1);

  const dialog = page.getByRole("dialog");
  const credit = async (button: string, maker: string) => {
    await page.getByRole("button", { name: button }).click();
    const option = await dialog.locator("option", { hasText: `${maker} ${marker}` }).getAttribute("value");
    await dialog.getByLabel("New maker").selectOption(option!);
    await dialog.getByRole("button", { name: "Review change" }).click();
    await dialog.getByRole("button", { name: "Confirm maker" }).click();
    await expect(page.getByText(`is now credited to ${maker} ${marker}.`)).toBeVisible();
    await expect(dialog).toHaveCount(0);
  };

  await credit(`Link maker to draft piece ${marker}`, "first");
  await expect(page.getByText("No products match these filters.")).toBeVisible();
  await page.getByLabel("Maker link").selectOption("");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await credit(`Change maker of live piece ${marker}`, "second");
  await expect(page.locator("tbody tr", { hasText: `live piece ${marker}` })).toContainText(`second ${marker}`);

  await page.getByRole("button", { name: `Passport of live piece ${marker}` }).click();
  await expect(dialog).toContainText("Tie and dye");
  // The labels are the shopper's own, not blanks.
  for (const label of await dialog.locator("dt").all()) await expect(label).not.toBeEmpty();
  await page.screenshot({ path: info.outputPath("passport.png") });
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);

  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(`links-${width}.png`) });
  }

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/products/${liveSlug}`);
  const passport = guest.locator("details", { hasText: "Tie and dye" });
  await passport.locator("summary").click();
  await expect(passport).toContainText(`second ${marker}`);
});
