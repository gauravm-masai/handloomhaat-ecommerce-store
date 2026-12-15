import { expect, test, type Page } from "@playwright/test";
import { testDb } from "../support/db";
import { registerShopper, removeShoppers } from "../support/shopper";

// Each test signs in as a new shopper made through the Create account form.
// Offers blouse stitching, and its first sleeve choice is "Sleeveless".
const STITCHABLE = "/products/nimbu-kota-doria-saree";

const made: string[] = [];
let shopper = "";
test.beforeEach(async ({ page }) => {
  shopper = await registerShopper(page);
  made.push(shopper);
});
test.afterAll(async () => {
  await removeShoppers(made);
});

async function bagWithStitchedSaree(page: Page) {
  await page.goto(STITCHABLE);
  await page.getByLabel(/Add blouse stitching/).check();
  await page.getByRole("button", { name: /^Add to bag/ }).click();
  await expect(page.getByText("Added to your bag.")).toBeVisible();
}

const overflowOf = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function fillAddress(page: Page) {
  await page.getByLabel("Full name").fill("Asha Rao");
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByLabel("Address line 1").fill("12 Park Road");
  await page.getByLabel("City").fill("Pune");
  await page.getByLabel("State").selectOption("Maharashtra");
  await page.getByLabel("PIN code").fill("411001");
}

const MEASURES: Record<string, string> = {
  Bust: "36", Underbust: "32", Waist: "30", Shoulder: "14", Armhole: "16",
  "Front neck depth": "6", "Back neck depth": "7", "Blouse length": "15.25",
};
async function fillMeasurements(page: Page) {
  for (const [label, value] of Object.entries(MEASURES)) await page.getByLabel(label, { exact: true }).fill(value);
}

for (const width of [360, 768, 1440]) {
  test(`checkout has no horizontal overflow at ${width}px`, async ({ page }) => {
    await bagWithStitchedSaree(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/checkout");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("an empty bag cannot reach checkout", async ({ page }) => {
  await page.goto("/checkout");
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole("heading", { name: "Your bag is empty" })).toBeVisible();
});

test("the bag leads to checkout, and checking out with nothing filled in names every problem", async ({ page }) => {
  await bagWithStitchedSaree(page);
  await page.goto("/cart");
  await page.getByRole("link", { name: "Proceed to checkout" }).click();
  await expect(page).toHaveURL(/\/checkout$/);
  // Sleeveless blouse: no sleeve measurements are asked for.
  await expect(page.getByLabel("Sleeve length")).toHaveCount(0);

  await page.getByRole("button", { name: /^Pay/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Please correct the highlighted fields." })).toBeVisible();
  await expect(page.getByLabel("Full name")).toBeFocused();
  await expect(page.getByText("Enter a valid 6-digit PIN code.")).toBeVisible();
  await page.getByLabel("Bust", { exact: true }).fill("36.1");
  await page.getByRole("button", { name: /^Pay/ }).click();
  await expect(page.getByText("Use a number such as 36 or 36.25. Steps are 0.25 inch.")).toBeVisible();
});

test("a failed payment keeps the bag; the retry places one order with measurements and an invoice", async ({ page }) => {
  await bagWithStitchedSaree(page);
  await page.goto("/checkout");
  await fillAddress(page);
  await fillMeasurements(page);

  await page.getByLabel("Net banking").check();
  await page.getByLabel("Payment fails").check();
  await page.getByRole("button", { name: /^Pay/ }).click();
  await expect(page.getByText("The payment did not go through.")).toBeVisible();
  await expect(page).toHaveURL(/\/checkout$/);
  // Everything typed is still there, and so is the bag.
  await expect(page.getByLabel("Full name")).toHaveValue("Asha Rao");
  await expect(page.getByLabel("Bust", { exact: true })).toHaveValue("36");
  await expect(page.getByRole("link", { name: "Bag, 1 items" })).toBeVisible();

  await page.getByLabel("Payment succeeds").check();
  await page.getByRole("button", { name: /^Pay/ }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}\?placed=1$/);
  await expect(page.getByRole("heading", { level: 1, name: "Track your order" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /^Expected by/ })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);
  await expect(page.getByText("Blouse length: 15.25")).toBeVisible();
  await expect(page.getByText("Asha Rao")).toBeVisible();
  // The bag is empty and the header has no count.
  await expect(page.getByRole("link", { name: "Bag", exact: true })).toBeVisible();

  const orderUrl = page.url();
  await page.getByRole("link", { name: "View invoice" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tax invoice" })).toBeVisible();
  await expect(page.getByText(/INV-\d{4}-\d{6}/).first()).toBeVisible();
  await expect(page.getByText(/GST included: ₹/)).toBeVisible();
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);

  // Opening the order again, or repeating the page, never makes a second one.
  await page.goto(orderUrl);
  expect(await testDb().order.count({ where: { customer: { email: shopper } } })).toBe(1);

  await page.goto("/orders/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "We could not find that order" })).toBeVisible();
});
