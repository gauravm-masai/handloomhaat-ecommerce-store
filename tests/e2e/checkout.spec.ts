import { expect, test, type Page } from "@playwright/test";
import { testDb } from "../support/db";
import { registerShopper, removeShoppers } from "../support/shopper";

// Each test signs in as a new shopper made through the Create account form.
const made: string[] = [];
let shopper = "";
test.beforeEach(async ({ page }) => {
  shopper = await registerShopper(page);
  made.push(shopper);
});
test.afterAll(async () => {
  await removeShoppers(made);
});

// The bag is filled through the database, so these tests are about checkout and not about the product page.
// The saree offers blouse stitching and a sleeveless choice, so no sleeve measurements are asked for.
async function bagWithStitchedSaree(page: Page) {
  const db = testDb();
  const customer = await db.customer.findUniqueOrThrow({ where: { email: shopper }, select: { id: true } });
  const products = await db.product.findMany({
    where: { status: "PUBLISHED", stitchingAllowed: true },
    select: { stitchingOptions: true, variants: { where: { active: true }, take: 1, select: { id: true, pricePaise: true } } },
  });
  const pick = (value: unknown) => {
    const o = (value ?? {}) as Record<string, string[] | undefined>;
    return o.sleeves?.includes("Sleeveless") ? o : null;
  };
  const product = products.find((p) => p.variants.length > 0 && pick(p.stitchingOptions));
  if (!product) throw new Error("No published saree offers a sleeveless blouse");
  const options = pick(product.stitchingOptions)!;
  const stitching = Object.fromEntries((["designs", "necklines", "sleeves", "linings"] as const).flatMap((k) => (options[k]?.length ? [[k, k === "sleeves" ? "Sleeveless" : options[k]![0]]] : [])));
  await db.cartLine.create({
    data: {
      customerId: customer.id,
      variantId: product.variants[0].id,
      configKey: `e2e|set:${crypto.randomUUID()}`,
      configSnapshot: { stitching, customColour: null },
      quantity: 1,
      firstPricePaise: product.variants[0].pricePaise,
    },
  });
  await page.goto("/cart");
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

for (const width of [1440]) {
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

  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Please correct the highlighted fields." })).toBeVisible();
  await expect(page.getByLabel("Full name")).toBeFocused();
  await expect(page.getByText("Enter a valid 6-digit PIN code.")).toBeVisible();
  // A field's message goes as soon as it is corrected.
  await page.getByLabel("PIN code").fill("560001");
  await expect(page.getByText("Enter a valid 6-digit PIN code.")).toHaveCount(0);
  await page.getByLabel("Bust", { exact: true }).fill("36.1");
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByText("Use a number such as 36 or 36.25. Steps are 0.25 inch.")).toBeVisible();
});

test("a failed payment keeps the bag; the retry places one order with measurements and an invoice", async ({ page }) => {
  await bagWithStitchedSaree(page);
  await page.goto("/checkout");
  await fillAddress(page);
  await fillMeasurements(page);

  await page.getByRole("button", { name: "Continue to payment" }).click();
  // The review shows the address and the gifting before anything is paid.
  await expect(page.getByRole("heading", { name: "Review your order" })).toBeVisible();
  await expect(page.getByText("Asha Rao, ").first()).toBeVisible();
  await page.getByLabel("Net banking").check();
  // The pretend bank screen asks for a fictional bank, and the demo panel decides the result.
  await page.getByRole("button", { name: /^Pay/ }).click();
  await expect(page.getByText("Choose a bank to continue.")).toBeVisible();
  await page.getByLabel("Choose your bank").selectOption({ index: 1 });
  await expect(page.getByText("Choose a bank to continue.")).toHaveCount(0);
  await page.getByLabel("Payment fails").check();
  await page.getByRole("button", { name: /^Pay/ }).click();
  await expect(page.getByText("The payment did not go through.")).toBeInViewport();
  await expect(page).toHaveURL(/\/checkout$/);
  await page.getByRole("button", { name: "Back to delivery details" }).click();
  // Everything typed is still there, and so is the bag.
  await expect(page.getByLabel("Full name")).toHaveValue("Asha Rao");
  await expect(page.getByLabel("Bust", { exact: true })).toHaveValue("36");
  await expect(page.getByRole("link", { name: "Bag, 1 items" })).toBeVisible();

  await page.getByRole("button", { name: "Continue to payment" }).click();
  await page.getByLabel("Payment succeeds").check();
  await page.getByRole("button", { name: /^Pay/ }).click();
  await expect(page).toHaveURL(/\/checkout\/confirmation\/[0-9a-f-]{36}\?placed=1$/);
  await expect(page.getByRole("heading", { level: 1, name: /is confirmed$/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue shopping" })).toBeVisible();
  await expect(page.getByText("Total paid")).toBeVisible();
  // The thank-you line shows once: the address loses its mark, so a refresh does not bring it back.
  await expect(page.getByRole("status").filter({ hasText: "Thank you" })).toBeVisible();
  await expect(page).toHaveURL(/\/confirmation\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Thank you" })).toHaveCount(0);
  await page.getByRole("link", { name: "Track this order" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Track your order" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /^Expected by/ })).toBeVisible();
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);
  await expect(page.getByText("Blouse length: 15.25")).toBeVisible();
  await expect(page.getByText("Asha Rao")).toBeVisible();
  // The bag is empty and the header has no count.
  await expect(page.getByRole("link", { name: "Bag", exact: true })).toBeVisible();

  const orderUrl = page.url();
  await page.getByRole("link", { name: "View invoice" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Tax invoice" })).toBeVisible();
  await expect(page.getByText(/INV-\d{4}-\d{6}/).first()).toBeVisible();
  await expect(page.getByText(/GST included: ₹/)).toBeVisible();
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);

  // Opening the order again, or repeating the page, never makes a second one.
  await page.goto(orderUrl);
  expect(await testDb().order.count({ where: { customer: { email: shopper } } })).toBe(1);

  await page.goto("/account/orders/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "We could not find that order" })).toBeVisible();
});
