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
  await expect(page.getByRole("button", { name: /Add to bag/ }).first()).toContainText("₹18,500");
  await page.getByLabel(/Add blouse stitching/).check();
  await expect(page.getByRole("button", { name: /Add to bag/ }).first()).toContainText("₹20,350");
  await expect(page.getByText("₹1,850").first()).toBeVisible();
  await page.getByLabel(/Add blouse stitching/).uncheck();
  await expect(page.getByRole("button", { name: /Add to bag/ }).first()).toContainText("₹18,500");
});

test("a sized piece cannot be added without choosing a size", async ({ page }) => {
  await page.goto(KURTA);
  await expect(page.getByRole("button", { name: "M", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: /Add to bag/ }).first().click();
  await expect(page.getByRole("alert").filter({ hasText: "Select a size first." })).toBeVisible();
  await expect(page.getByRole("button", { name: "S", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: /Add to bag/ }).first().click();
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

test("the zoom button works once the full-screen picture has loaded", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(ARUNA);
  await page.getByRole("button", { name: "Open full-screen gallery" }).click();
  const zoom = page.getByRole("button", { name: "Zoom in" });
  await expect(zoom).toBeEnabled();
  await zoom.click();
  await expect(page.getByRole("button", { name: /Zoom out|Zoom$/i }).first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("dialog").locator("img").first()).toHaveAttribute("src", /zoom\.webp/);
});

test("thumbnails are labelled and the note says images are AI-generated", async ({ page }) => {
  await page.goto(ARUNA);
  await expect(page.getByText("Fabric detail", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/AI-generated illustrations/)).toBeVisible();
});

test("editing the PIN code clears the old delivery date", async ({ page }) => {
  await page.goto(ARUNA);
  const pin = page.getByLabel("Delivery PIN code");
  await pin.fill("560001");
  await page.getByRole("button", { name: "Check delivery" }).click();
  await expect(page.getByText(/Free delivery by \d+ \w+/)).toBeVisible();
  await pin.fill("56000");
  await expect(page.getByText(/Free delivery by \d+ \w+/)).toHaveCount(0);
});

test("quantity steps within limits and the sticky bar shows when the button scrolls away", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto(ARUNA);
  await page.getByRole("button", { name: "More" }).first().click();
  await expect(page.getByRole("button", { name: /Add to bag/ }).first()).toContainText("₹37,000");
  await expect(page.getByRole("button", { name: "Fewer" }).first()).toBeEnabled();
  await page.getByRole("button", { name: "Fewer" }).first().click();
  await expect(page.getByRole("button", { name: "Fewer" }).first()).toBeDisabled();
  // Just past the Add to bag row, the bar appears.
  await page.getByRole("button", { name: /Add to bag/ }).first().evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().bottom + window.scrollY + 40));
  await expect(page.getByRole("region", { name: "Buy this piece" })).toBeVisible();
  // At the foot of the page it steps aside, so the footer links stay clickable.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByRole("region", { name: "Buy this piece" })).toBeHidden();
});

test("the men's size guide says Chest, not Bust", async ({ page }) => {
  await page.goto(KURTA);
  await page.getByRole("button", { name: "Size guide" }).click();
  const heads = page.getByRole("dialog", { name: "Size guide" }).getByRole("columnheader");
  await expect(heads.filter({ hasText: "Chest" })).toHaveCount(1);
  await expect(heads.filter({ hasText: "Bust" })).toHaveCount(0);
});

test("listing: Clear all keeps the sort, an invalid range has no chips, New Arrivals titles the page", async ({ page }) => {
  await page.goto("/products?sort=price-asc&weave=Kanjeevaram");
  await page.locator("#listing-filters").getByRole("link", { name: /clear/i }).first().click();
  await expect(page).toHaveURL(/sort=price-asc/);
  await expect(page).not.toHaveURL(/weave=/);
  await page.goto("/products?min=9000&max=100");
  await expect(page.getByRole("list", { name: /applied/i })).toHaveCount(0);
  await page.goto("/products?sort=newest");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("New Arrivals");
  await expect(page.getByRole("button", { name: "Search by image" })).toBeVisible();
});

test("the rating near the title shows stars and opens the Customer reviews section", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/products/ritwik-bhagalpuri-kurta");
  const jump = page.getByRole("link", { name: /Read customer reviews/ });
  await expect(jump).toContainText("★");
  await expect(jump).toContainText(/\(\d+ reviews\)/);
  const section = page.locator("#pdp-reviews");
  await expect(section).not.toHaveAttribute("open", "");
  await jump.click();
  await expect(section).toHaveAttribute("open", "");
  await expect(section.locator("summary")).toBeInViewport();
});

test("a listing card says '1 review' in the singular and disabled filters have no matches", async ({ page }) => {
  await page.goto("/products");
  await expect(page.getByText(/\(1 reviews\)/)).toHaveCount(0);
  const disabled = page.locator("#listing-filters input[type=checkbox]:disabled");
  await page.goto("/products?weave=Kanjeevaram");
  for (const box of await disabled.all()) await expect(box.locator("xpath=..")).toContainText("0");
});

test("a guest reads the weave story on a product page, labelled as AI-generated", async ({ page }) => {
  await page.goto(ARUNA);
  const story = page.getByRole("region", { name: "About the Kanjeevaram weave" });
  await expect(story).toBeVisible();
  await expect(story.getByText(/AI-generated story/)).toBeVisible();
});
