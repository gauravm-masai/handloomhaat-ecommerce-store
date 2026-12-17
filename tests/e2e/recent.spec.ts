import { expect, test, type Page } from "@playwright/test";
import { registerShopper, removeShoppers } from "../support/shopper";

const ARUNA = { name: "Aruna Kanjeevaram Saree", path: "/products/aruna-kanjeevaram-saree" };
const NILA = { name: "Nila Pochampally Ikat Saree", path: "/products/nila-pochampally-ikat-saree" };

const made: string[] = [];
test.afterAll(async () => {
  await removeShoppers(made);
});

async function open(page: Page, product: typeof ARUNA) {
  await page.goto(product.path);
  await expect(page.getByRole("heading", { level: 1, name: product.name })).toBeVisible();
  // The view is recorded once the page is live in the browser.
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("hh.recent") ?? "")).not.toBe("");
}

const names = (page: Page) => page.locator("main ul article h3");
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("newest first, once each, through refresh, remove, undo and clear", async ({ page }) => {
  test.slow(); // many round trips to the hosted database
  await page.goto("/recently-viewed");
  await expect(page.getByRole("heading", { name: "No pieces viewed yet" })).toBeVisible();

  await open(page, ARUNA);
  await open(page, NILA);
  await open(page, ARUNA);
  await page.goto("/recently-viewed");
  await expect(names(page)).toHaveText([ARUNA.name, NILA.name]);
  await page.reload();
  await expect(names(page)).toHaveText([ARUNA.name, NILA.name]);

  // Quick view moves a piece to the top and the dialog stays open while the grid reorders.
  await page.getByRole("button", { name: `Quick view: ${NILA.name}` }).click();
  await expect(names(page)).toHaveText([NILA.name, ARUNA.name]);
  await expect(page.locator("dialog:modal")).toHaveCount(1);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: `Remove ${NILA.name} from recently viewed` }).click();
  await expect(names(page)).toHaveText([ARUNA.name]);
  await expect(page.getByRole("button", { name: `Remove ${ARUNA.name} from recently viewed` })).toBeFocused();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(names(page)).toHaveText([NILA.name, ARUNA.name]);

  await page.getByRole("button", { name: "Clear viewing history" }).click();
  await expect(page.getByRole("dialog")).toContainText("all 2 viewed pieces");
  await page.keyboard.press("Escape");
  await expect(names(page)).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Clear viewing history" })).toBeFocused();
  await page.getByRole("button", { name: "Clear viewing history" }).click();
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByRole("heading", { name: "No pieces viewed yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Explore the collection" })).toBeFocused();
});

test("the header menu leads to the page", async ({ page }) => {
  await page.goto("/");
  const header = page.locator("header");
  const phone = (page.viewportSize()?.width ?? 0) < 1280;
  if (phone) await header.locator("summary").first().click();
  else await header.getByRole("button", { name: "More" }).click();
  await header.getByRole("link", { name: "Recently viewed" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/recently-viewed$/);
});

test("the listing shows a strip, and signing in starts a new visit", async ({ page }) => {
  test.slow();
  await open(page, ARUNA);
  await page.goto("/products");
  const strip = page.getByRole("region", { name: "Recently viewed" });
  await expect(strip.getByRole("link", { name: ARUNA.name })).toBeVisible();

  made.push(await registerShopper(page));
  await page.goto("/recently-viewed");
  await expect(page.getByRole("heading", { name: "No pieces viewed yet" })).toBeVisible();

  await open(page, NILA);
  await page.context().clearCookies(); // the session ends
  await page.goto("/recently-viewed");
  await expect(page.getByRole("heading", { name: "No pieces viewed yet" })).toBeVisible();
});

for (const width of [360, 768, 1440]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, ARUNA);
    await page.goto("/recently-viewed");
    await expect(names(page)).toHaveText([ARUNA.name]);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
}
