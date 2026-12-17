// Search in a browser. The AI's reply to a picture is faked at the network edge;
// suggestions, filters and sign-in are real.
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { testDb } from "../support/db";
import { registerShopper, removeShoppers } from "../support/shopper";

const made: string[] = [];
test.afterAll(async () => {
  await removeShoppers(made);
});

const BOX = { name: "Search the collection" };

test("a suggestion chosen by keyboard searches for that piece", async ({ page }) => {
  await page.goto("/products");
  const box = page.getByRole("combobox", BOX);
  await box.fill("Arun");
  const option = page.getByRole("option", { name: /Aruna Kanjeevaram Saree/ });
  await expect(option).toBeVisible();
  await box.press("Escape");
  await expect(option).toBeHidden();
  await box.press("ArrowDown");
  await box.press("ArrowDown");
  await expect(box).toHaveAttribute("aria-activedescendant", /-0$/);
  await box.press("Enter");
  await expect(page).toHaveURL(/q=Aruna/);
  await expect(page.getByRole("link", { name: "Aruna Kanjeevaram Saree" }).first()).toBeVisible();
});

test("a price range is applied, shown as chips and kept beside the words when cleared", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/products?q=saree&min=9000&max=1000");
  const rail = page.locator("#listing-filters");
  await expect(rail.getByRole("alert")).toContainText("minimum is higher");
  await rail.getByLabel("Minimum price in rupees").fill("1000");
  await rail.getByLabel("Maximum price in rupees").fill("9000");
  await rail.getByRole("button", { name: "Apply price" }).click();
  await expect(page.getByRole("link", { name: /Remove filter: Up to ₹9,000/ })).toBeVisible();
  await rail.getByRole("link", { name: "Clear all" }).click();
  await expect(page).toHaveURL(/\/products\?q=saree$/);
});

test("no exact match offers labelled alternatives", async ({ page }) => {
  await page.goto("/products?q=kanjeevaram+saree+under+100");
  await expect(page.getByRole("heading", { name: "Close alternatives" })).toBeVisible();
  await expect(page.getByText(/^Differs on: /).first()).toContainText("price");
});

test("the header's search link lands in the box", async ({ page }) => {
  await page.goto("/search");
  await expect(page.getByRole("combobox", BOX)).toBeFocused();
});

test("a guest is asked to sign in for image search, and returns to the same search", async ({ page }) => {
  await page.goto("/products?q=silk");
  await page.getByRole("button", { name: "Search by image" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=%2Fproducts%3Fq%3Dsilk");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

for (const width of [1440]) {
  test(`search has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/products?q=saree");
    await expect(page.getByRole("combobox", BOX)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("a signed-in shopper searches by picture, narrows the result and removes it", async ({ page }) => {
  test.slow(); // many round trips to the hosted database
  await page.setViewportSize({ width: 1440, height: 900 });
  made.push(await registerShopper(page));
  const product = await testDb().product.findFirstOrThrow({ where: { slug: "aruna-kanjeevaram-saree" }, select: { code: true } });
  await page.route("**/api/search/image", (route) => route.fulfill({ json: { kind: "matches", matches: [{ code: product.code, alike: ["colour"] }], left: 19, limit: 20 } }));

  await page.goto("/products");
  await page.getByRole("button", { name: "Search by image" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Find similar pieces" })).toBeDisabled();
  await dialog.getByLabel(/use AI for image search/).check();
  await dialog.getByLabel("I agree to use this picture for product search.").check();
  const picture = await sharp({ create: { width: 600, height: 900, channels: 3, background: "#882222" } }).jpeg().toBuffer();
  await dialog.locator('input[type="file"]').setInputFiles({ name: "cloth.jpg", mimeType: "image/jpeg", buffer: picture });
  await dialog.getByRole("button", { name: "Find similar pieces" }).click();

  await expect(page.getByRole("heading", { name: "Similar pieces: 1" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Similar: colour")).toBeVisible();
  await page.locator("#listing-filters").getByLabel(/^Kanjeevaram/).check();
  await expect(page.getByRole("heading", { name: "Similar pieces: 1" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Remove picture" }).click();
  await expect(page.getByRole("list", { name: "Product results" })).toBeVisible();
});
