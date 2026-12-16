import { expect, test } from "@playwright/test";
import { PASSWORD, registerShopper, removeShoppers } from "../support/shopper";

const ARUNA = "/products/aruna-kanjeevaram-saree";
const NAME = "Aruna Kanjeevaram Saree";

const made: string[] = [];
test.afterAll(async () => {
  await removeShoppers(made);
});

test("a guest signs in from the heart, returns to the product and saves it on purpose", async ({ page }) => {
  const email = await registerShopper(page);
  made.push(email);
  await page.context().clearCookies();

  await page.goto(ARUNA);
  await page.getByRole("button", { name: `Save ${NAME} to wishlist` }).first().click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(ARUNA));

  const heart = page.getByRole("button", { name: `Save ${NAME} to wishlist` }).first();
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await heart.click();
  await expect(page.getByRole("button", { name: `Remove ${NAME} from wishlist` }).first()).toHaveAttribute("aria-pressed", "true");
});

test("save, remove with undo, move to the bag and back", async ({ page }) => {
  test.slow(); // many round trips to the hosted database
  made.push(await registerShopper(page));
  await page.goto("/wishlist");
  await expect(page.getByRole("heading", { name: "Nothing saved yet" })).toBeVisible();

  await page.goto(ARUNA);
  await page.getByRole("button", { name: `Save ${NAME} to wishlist` }).first().click();
  await expect(page.getByText(`${NAME} saved.`)).toBeVisible();
  await page.getByRole("link", { name: "View wishlist" }).click();
  await expect(page).toHaveURL(/\/wishlist$/);

  await page.getByRole("button", { name: `Remove ${NAME} from wishlist` }).click();
  await expect(page.getByRole("heading", { name: "Nothing saved yet" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("link", { name: NAME })).toBeVisible();

  await page.getByRole("button", { name: `Quick view of ${NAME}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Move to bag" }).click();
  await expect(page.getByText(`${NAME} moved to your bag.`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nothing saved yet" })).toBeVisible();

  await page.getByRole("link", { name: "View bag" }).click();
  await page.getByRole("button", { name: `Move ${NAME} to your wishlist` }).click();
  await expect(page.getByRole("heading", { name: "Your bag is empty" })).toBeVisible();
  // On a phone the header heart sits inside the menu, so it is looked for whether or not it shows.
  await expect(page.locator('header a[aria-label="Wishlist, 1 saved"]')).toHaveCount(1);
});

for (const width of [360, 768, 1440]) {
  test(`wishlist with a piece has no horizontal overflow at ${width}px`, async ({ page }) => {
    made.push(await registerShopper(page));
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ARUNA);
    await page.getByRole("button", { name: `Save ${NAME} to wishlist` }).first().click();
    await expect(page.getByText(`${NAME} saved.`)).toBeVisible();
    await page.goto("/wishlist");
    await expect(page.getByRole("link", { name: NAME })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
