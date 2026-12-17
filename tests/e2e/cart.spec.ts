import { expect, test } from "@playwright/test";
import { registerShopper, removeShoppers } from "../support/shopper";

// Each test signs in as a new shopper made through the Create account form.
const ARUNA = "/products/aruna-kanjeevaram-saree";
// Offers blouse stitching; the Aruna saree does not.
const STITCHABLE = "/products/nimbu-kota-doria-saree";

const made: string[] = [];
test.beforeEach(async ({ page }) => {
  made.push(await registerShopper(page));
});
test.afterAll(async () => {
  await removeShoppers(made);
});

for (const width of [1440]) {
  test(`bag has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/cart");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("an empty bag says so and leads back to the shop", async ({ page }) => {
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "Your bag is empty" })).toBeVisible();
  await page.getByRole("link", { name: "Shop all products" }).click();
  await expect(page).toHaveURL(/\/products/);
});

test("adding a saree from its page fills the bag, the header count and survives a reload", async ({ page }) => {
  await page.goto(ARUNA);
  await page.getByRole("button", { name: /^Add to bag/ }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Added to your bag." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Bag, 1 items" })).toBeVisible();

  await page.getByRole("link", { name: "View bag" }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole("link", { name: "Aruna Kanjeevaram Saree" }).first()).toBeVisible();

  await page.getByRole("button", { name: /^Increase quantity/ }).click();
  await expect(page.getByRole("link", { name: "Bag, 2 items" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("group", { name: "Quantity" }).getByText("2", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: /^Remove Aruna/ }).click();
  await expect(page.getByRole("heading", { name: "Your bag is empty" })).toBeVisible();
});

test("blouse stitching adds its fee and a separate line", async ({ page }) => {
  await page.goto(STITCHABLE);
  await page.getByRole("button", { name: /^Add to bag/ }).first().click();
  await expect(page.getByText("Added to your bag.")).toBeVisible();
  await page.getByLabel(/Add blouse stitching/).check();
  await page.getByRole("button", { name: /^Add to bag/ }).first().click();
  await expect(page.getByRole("link", { name: "Bag, 2 items" })).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByText(/Blouse stitching:/)).toBeVisible();
  await expect(page.getByText("Made to order")).toBeVisible();
});

test("the header bag link opens the bag", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /^Bag/ }).click();
  await expect(page).toHaveURL(/\/cart$/);
});

test("Remove can be undone, and the wireframe's sections are on the page", async ({ page }) => {
  await page.goto(ARUNA);
  await page.getByRole("button", { name: /^Add to bag/ }).first().click();
  await expect(page.getByText("Added to your bag.")).toBeVisible();
  await page.goto("/cart");

  await expect(page.getByText("Products (1)")).toBeVisible();
  await expect(page.getByText("Offer codes and loyalty points can be added at checkout.")).toBeVisible();
  await expect(page.getByText("Need help with your bag?")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Saved for later/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "You may also like" })).toBeVisible();

  await page.getByRole("button", { name: /^Remove Aruna/ }).click();
  await expect(page.getByRole("heading", { name: "Your bag is empty" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("link", { name: "Aruna Kanjeevaram Saree" }).first()).toBeVisible();
});

test("Save for later moves a line under the bag, and Move to bag brings it back", async ({ page }) => {
  await page.goto(ARUNA);
  await page.getByRole("button", { name: /^Add to bag/ }).first().click();
  await expect(page.getByText("Added to your bag.")).toBeVisible();
  await page.goto("/cart");

  await page.getByRole("button", { name: /^Save Aruna.* for later/ }).click();
  await expect(page.getByRole("heading", { name: "Your bag is empty" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Saved for later (1)" })).toBeVisible();

  await page.getByRole("button", { name: /^Move Aruna.* to your bag/ }).click();
  await expect(page.getByRole("heading", { name: "Saved for later (0)" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Quantity" })).toBeVisible();
});
