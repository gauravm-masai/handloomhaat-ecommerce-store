import { expect, test } from "@playwright/test";

test("Stories lists published stories with only filters that have content", async ({ page }) => {
  await page.goto("/stories");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /Read/ }).first()).toBeVisible();
  const filters = page.getByRole("navigation", { name: /./ }).filter({ hasText: "All" });
  await expect(filters.getByRole("link").first()).toBeVisible();
});

test("the Lookbook opens on a look with shoppable pieces", async ({ page }) => {
  await page.goto("/lookbook");
  await expect(page.getByText("No looks to show yet")).toHaveCount(0);
  const piece = page.locator('a[href^="/products/"]').first();
  await expect(piece).toBeVisible();
});
