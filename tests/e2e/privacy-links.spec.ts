import { expect, test } from "@playwright/test";

test("the Privacy Notice explains AI, photos, providers and retention, and links onward", async ({ page }) => {
  await page.goto("/privacy");
  for (const name of ["AI features and your data", "Photos and pictures", "Who else handles your data", "How long we keep things"]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
  const related = page.locator("main").getByRole("region", { name: "Related pages" });
  await expect(related.getByRole("link", { name: /^Terms and Conditions/ })).toHaveAttribute("href", "/terms");
  await expect(related.getByRole("link", { name: /^Customer support/ })).toHaveAttribute("href", "/help");
});

test("Terms and the support page agree on the shared AI limit and link to privacy", async ({ page }) => {
  await page.goto("/terms");
  await expect(page.getByText(/between support chat, the personal stylist, image search and colour previews/)).toBeVisible();
  await page.goto("/help");
  await expect(page.getByRole("link", { name: "Privacy notice" }).last()).toHaveAttribute("href", "/privacy");
  await expect(page.getByRole("link", { name: "Terms and Conditions" }).last()).toHaveAttribute("href", "/terms");
});
