import { expect, test } from "@playwright/test";

test("an unknown address shows the 404 page with a way back, and does not echo the address", async ({ page }) => {
  const response = await page.goto("/no-such-page-secret-xyz");
  expect(response?.status()).toBe(404);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("We couldn’t find that page.");
  await expect(heading).toBeFocused();
  await expect(page.getByText("secret-xyz")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link", { name: "Shop the collection" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Visit Help" })).toBeVisible();
});

test("a product that does not exist gets the generic unavailable page", async ({ page }) => {
  // Missing products answer a real 404: the listing loading screen no longer wraps product pages.
  const response = await page.goto("/products/no-such-saree");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This piece is no longer available.");
});

test("a stale sign-in cookie sends a shopper to sign in with a clear notice, and guests see none", async ({ page, context, baseURL }) => {
  await page.goto("/login?next=/account");
  await expect(page.getByText("Your session has ended")).toHaveCount(0);
  await context.addCookies([{ name: "hh-shopper.session_token", value: "stale.value", url: baseURL! }]);
  await page.goto("/login?next=/account");
  await expect(page.getByRole("status").filter({ hasText: "Your session has ended" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue as guest" })).toBeVisible();
});

for (const path of ["weavers", "weaves", "stories", "lookbook", "fabrics", "products"]) {
  test(`an unknown ${path} page answers a real 404`, async ({ page }) => {
    const response = await page.goto(`/${path}/no-such-page-zz`);
    expect(response?.status()).toBe(404);
  });
}

test("reviews of an unknown product answer a real 404", async ({ page }) => {
  const response = await page.goto("/products/no-such-page-zz/reviews");
  expect(response?.status()).toBe(404);
});
