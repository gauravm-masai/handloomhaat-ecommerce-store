import { expect, test } from "@playwright/test";

// A guest who opens a private page is sent to sign in, and the sign-in remembers where they were going.
for (const path of ["/account/orders", "/orders", "/account/wishlist", "/wishlist", "/account/returns"]) {
  test(`guest on ${path} is sent to sign in with the right destination`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?next=/);
    const next = new URL(page.url()).searchParams.get("next");
    expect(next).toBe(path.replace(/^\/(orders|wishlist)/, "/account/$1"));
  });
}

test("the returns and exchanges policy is public", async ({ page }) => {
  await page.goto("/help/returns");
  await expect(page).toHaveURL(/\/help\/returns$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Customer support" })).toBeVisible();
});
