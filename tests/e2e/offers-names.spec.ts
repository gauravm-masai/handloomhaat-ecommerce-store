import { expect, test } from "@playwright/test";

test("the Offers page shows meaningful names and no numbered campaign names", async ({ page }) => {
  await page.goto("/offers");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/(Winter Shawls|Wedding Season|New Year Looms|Member Preview) \d{2}\b/);
  await expect(page.getByText("Winter Shawls: 25% off").first()).toBeVisible();
});
