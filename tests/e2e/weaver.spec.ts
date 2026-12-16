import { expect, test } from "@playwright/test";

const KAVITHA = "/weavers/kavitha-elango";

test("a product links to its weaver, whose page lists the weaver's pieces", async ({ page }) => {
  await page.goto("/products/aruna-kanjeevaram-saree");
  await page.locator("#maker").getByRole("link", { name: "Kavitha Elango" }).click();
  await expect(page).toHaveURL(/\/weavers\/kavitha-elango/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kavitha Elango");
  await expect(page.getByRole("link", { name: "Aruna Kanjeevaram Saree" }).first()).toBeVisible();
});

test("the profile shows hero, pieces, craft notes, portfolio and more weavers, and the viewer works from the keyboard", async ({ page }) => {
  await page.goto(KAVITHA);
  await expect(page.getByRole("link", { name: "Shop the collection" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shop Kavitha’s work" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Portfolio and textile studies" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meet more weavers" })).toBeVisible();
  await expect(page.getByText(/AI-generated illustrations/)).toBeVisible();

  const open = page.getByRole("button", { name: /^Enlarge: / }).first();
  await open.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/^1 of \d+/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});

for (const width of [360, 768, 1440]) {
  test(`weaver page has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(KAVITHA);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("an unknown weaver gets a calm page with the way back", async ({ page }) => {
  await page.goto("/weavers/no-such-weaver");
  await expect(page.getByRole("heading", { name: "We could not find this weaver" })).toBeVisible();
  await page.getByRole("link", { name: "Back to shop" }).click();
  await expect(page).toHaveURL(/\/products$/);
});

test("the directory lists weavers, filters by search and state, and recovers from no match", async ({ page }) => {
  await page.goto("/weavers");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Our weavers");
  const results = page.getByRole("list", { name: "Weavers" });
  await expect(results.getByRole("link", { name: /Kavitha Elango/ })).toBeVisible();

  await page.getByRole("searchbox", { name: "Search weavers" }).fill("kanjeevaram");
  await expect(page).toHaveURL(/q=kanjeevaram/);
  // Not an exact count: other tests publish their own Kanjeevaram pieces while this one runs.
  await expect(results.getByRole("link", { name: /Kavitha Elango/ })).toBeVisible();
  await expect(results.getByRole("link", { name: /Junali Deka/ })).toHaveCount(0);

  await page.getByRole("searchbox", { name: "Search weavers" }).fill("zzzzqq");
  await expect(page.getByRole("heading", { name: "No matching weavers" })).toBeVisible();
  await page.getByRole("link", { name: "Show all weavers" }).click();
  await expect(page).toHaveURL(/\/weavers$/);
  await expect(results.getByRole("link", { name: /Kavitha Elango/ })).toBeVisible();
});

test("the list view and ordering are kept in the address, and a card opens the profile", async ({ page }) => {
  await page.goto("/weavers");
  await page.getByRole("button", { name: "List" }).click();
  await expect(page).toHaveURL(/view=list/);
  await expect(page.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Sort weavers").selectOption("name-desc");
  await expect(page).toHaveURL(/sort=name-desc/);
  await page.getByRole("list", { name: "Weavers" }).getByRole("link", { name: /Kavitha Elango/ }).click();
  await expect(page).toHaveURL(/\/weavers\/kavitha-elango/);
  await page.goBack();
  await expect(page).toHaveURL(/view=list/);
});

for (const width of [360, 768, 1440]) {
  test(`directory has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/weavers");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
