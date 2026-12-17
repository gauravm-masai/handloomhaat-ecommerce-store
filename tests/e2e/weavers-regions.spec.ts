import { expect, test } from "@playwright/test";

test("Our Weavers explains why it counts more states than Regions", async ({ page }) => {
  await page.goto("/weavers");
  await expect(page.getByText(/Our weavers live in \d+ states\. Pieces are on sale from \d+ of them/)).toBeVisible();
  await page.goto("/regions");
  await expect(page.getByText(/These are the \d+ states with pieces on sale/)).toBeVisible();
});

test("a weaver with no pieces on sale offers alternatives", async ({ page }) => {
  await page.goto("/weavers");
  await page.getByRole("link", { name: /Dolma Angmo/ }).first().click();
  await expect(page.getByText(/No pieces by Dolma Angmo are on sale/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /you may like these/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Browse all handlooms" })).toBeVisible();
});
