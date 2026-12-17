import { expect, test } from "@playwright/test";

for (const path of ["/help/faq", "/terms"]) {
  for (const width of [360, 768, 1440]) {
    test(`${path} has no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  }
}

test("a guest can search, filter and expand the FAQ", async ({ page }) => {
  await page.goto("/help/faq");
  const rows = page.locator("main details");
  await expect(rows).toHaveCount(30);

  await page.getByRole("button", { name: "Return window" }).click();
  await expect(page.locator("#q-return")).toHaveAttribute("open", "");

  await page.getByRole("searchbox").fill("zeppelin");
  await page.getByRole("button", { name: "Show all questions" }).click();
  await expect(rows).toHaveCount(30);

  await page.getByRole("button", { name: /^Customisation/ }).click();
  const shown = await rows.count();
  await page.getByRole("button", { name: "Expand all" }).click();
  await expect(page.locator("main details[open]")).toHaveCount(shown);
  await page.getByRole("button", { name: /^All questions/ }).click();
  // The answer opened by the popular search stays open alongside them.
  await expect(page.locator("main details[open]")).toHaveCount(shown + 1);
  expect(page.url()).not.toContain("?");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the answers can still be opened and the terms read", async ({ page }) => {
    await page.goto("/help/faq");
    await page.getByText("How much does delivery cost?").click();
    await expect(page.getByText("Delivery is free. Enter your PIN code")).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "Search questions and answers" })).toHaveCount(0);

    await page.goto("/terms#returns");
    await expect(page.locator("article section")).toHaveCount(14);
    await expect(page.locator("#returns")).toBeInViewport();
  });
});

test("the footer leads to both pages", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await footer.getByRole("link", { name: "FAQs" }).click();
  await expect(page).toHaveURL(/\/help\/faq$/);
  await footer.getByRole("link", { name: "Terms and Conditions" }).click();
  await expect(page).toHaveURL(/\/terms$/);
});
