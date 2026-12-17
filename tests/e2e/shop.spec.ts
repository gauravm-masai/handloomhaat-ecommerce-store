import { expect, test } from "@playwright/test";

const ARUNA = "/products/aruna-kanjeevaram-saree";
const KURTA = "/products/neel-pochampally-ikat-kurta";

for (const [name, path] of [["listing", "/products"], ["product", ARUNA]] as const) {
  for (const width of [1440]) {
    test(`${name} has no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}

test("filtering to Kanjeevaram silk shows Aruna, with removable chips", async ({ page }) => {
  await page.goto("/products");
  const rail = page.locator("#listing-filters");
  // On a phone the filters sit behind a button.
  // Wait for the streamed page before asking which of the two is there.
  await expect(rail.or(page.getByRole("button", { name: "Filters" })).filter({ visible: true }).first()).toBeVisible();
  if (!(await rail.isVisible())) await page.getByRole("button", { name: "Filters" }).click();
  await rail.getByLabel(/^Kanjeevaram/).check();
  await expect(page).toHaveURL(/weave=Kanjeevaram/);
  await rail.getByText("Fabric", { exact: true }).click();
  await rail.getByLabel(/^Silk\s*\d/).first().check();
  await expect(page).toHaveURL(/fabric=Silk/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kanjeevaram");
  await expect(page.getByRole("link", { name: "Aruna Kanjeevaram Saree" }).first()).toBeVisible();
  await page.getByRole("link", { name: "Remove filter: Silk" }).click();
  await expect(page).not.toHaveURL(/fabric=/);
});

test("a filter that matches nothing offers the way back", async ({ page }) => {
  await page.goto("/products?weave=Kanjeevaram&fabric=Wool");
  await expect(page.getByRole("heading", { name: "No matching pieces" })).toBeVisible();
  await page.getByRole("link", { name: "Show all handlooms" }).click();
  await expect(page).toHaveURL(/\/products$/);
});

test("a malformed address is handled, not an error", async ({ page }) => {
  const response = await page.goto("/products?sort=%00&price=zz&weave=" + "x".repeat(300));
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("search narrows the list once submitted", async ({ page }) => {
  await page.goto("/products");
  const box = page.getByRole("combobox", { name: "Search the collection" });
  await box.fill("jamdani");
  await box.press("Enter");
  await expect(page).toHaveURL(/q=jamdani/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("jamdani");
});

test("quick view opens, closes with Escape and returns focus to its button", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/products");
  const button = page.getByRole("button", { name: /^Quick view: / }).first();
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button).toBeFocused();
});

test("stitching adds the fee and days, from the server", async ({ page }) => {
  await page.goto(ARUNA);
  await expect(page.getByRole("button", { name: /Add to bag/ })).toContainText("₹18,500");
  await page.getByLabel(/Add blouse stitching/).check();
  await expect(page.getByRole("button", { name: /Add to bag/ })).toContainText("₹20,350");
  await expect(page.getByText("₹1,850").first()).toBeVisible();
  await page.getByLabel(/Add blouse stitching/).uncheck();
  await expect(page.getByRole("button", { name: /Add to bag/ })).toContainText("₹18,500");
});

test("a sized piece cannot be added without choosing a size", async ({ page }) => {
  await page.goto(KURTA);
  await expect(page.getByRole("button", { name: "M", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: /Add to bag/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Select a size first." })).toBeVisible();
  await expect(page.getByRole("button", { name: "S", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: /Add to bag/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Select a size first." })).toHaveCount(0);
});

test("the size guide opens and Escape returns focus", async ({ page }) => {
  await page.goto(KURTA);
  const open = page.getByRole("button", { name: "Size guide" });
  await open.click();
  await expect(page.getByRole("dialog", { name: "Size guide" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "36" }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

test("a bad PIN code is explained and the value kept; a good one gives a date", async ({ page }) => {
  await page.goto(ARUNA);
  const pin = page.getByLabel("Delivery PIN code");
  await pin.fill("123");
  await page.getByRole("button", { name: "Check delivery" }).click();
  await expect(page.getByText("Enter a valid six-digit PIN code.")).toBeVisible();
  await expect(pin).toHaveValue("123");
  await pin.fill("560001");
  await page.getByRole("button", { name: "Check delivery" }).click();
  await expect(page.getByText(/Free delivery by \d+ \w+/)).toBeVisible();
});

test("the gallery opens full screen, steps with the arrow keys and closes with Escape", async ({ page }) => {
  await page.goto(ARUNA);
  const open = page.getByRole("button", { name: "Open full-screen gallery" });
  await open.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("1 / ");
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toContainText("2 / ");
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

test("a product that is not available shows a calm page with the way back", async ({ page }) => {
  await page.goto("/products/no-such-saree");
  await expect(page.getByRole("heading", { name: "This piece is no longer available." })).toBeVisible();
  await page.getByRole("link", { name: "Shop the collection" }).last().click();
  await expect(page).toHaveURL(/\/products$/);
});

test("Back to shop returns to the same filters", async ({ page }) => {
  await page.goto("/products?weave=Kanjeevaram");
  await page.getByRole("link", { name: "Aruna Kanjeevaram Saree" }).first().click();
  await expect(page).toHaveURL(/aruna-kanjeevaram-saree/);
  await page.getByRole("link", { name: /Back to shop/ }).click();
  await expect(page).toHaveURL(/weave=Kanjeevaram/);
});
