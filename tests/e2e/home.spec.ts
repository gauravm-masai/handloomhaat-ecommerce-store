import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { testDb } from "../support/db";

for (const width of [1440]) {
  test(`home page has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("link", { name: "HandloomHaat home" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("skip link is the first focusable element", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
});

test("a first visit opens on the stored brand hero, with a brand line from the database", async ({ page }) => {
  const db = testDb();
  const fallback = await db.heroSlide.findFirstOrThrow({ where: { fallback: true }, include: { product: true } });
  const lines = (await db.heroTagline.findMany({ where: { paused: false } })).map((l) => l.headline);
  await page.goto("/");
  // The words are a brand line drawn for this hour; with none stored, the slide's own headline.
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toBeVisible();
  const text = (await heading.textContent())?.trim() ?? "";
  expect(lines.length > 0 ? lines : [fallback.headline]).toContain(text);
  // The slide shows the product in its picture, so it offers "Shop this look".
  expect(fallback.product).not.toBeNull();
  await expect(page.getByRole("link", { name: "Shop this look" }).first()).toHaveAttribute("href", `/products/${fallback.product!.slug}`);
});

test("hero can be stepped, paused and played from the keyboard", async ({ page }) => {
  await page.goto("/");
  const hero = page.getByRole("region", { name: /./, includeHidden: false }).filter({ has: page.getByRole("button", { name: /next slide/i }) });
  await expect(hero).toBeVisible();
  const first = await page.getByRole("heading", { level: 1 }).innerText();
  await page.getByRole("button", { name: /next slide/i }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(first);
  // Choosing a slide stops autoplay, so the button now offers Play.
  await expect(page.getByRole("button", { name: /play slides/i })).toBeVisible();
  await page.getByRole("button", { name: /play slides/i }).click();
  await expect(page.getByRole("button", { name: /pause slides/i })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
});

test("a change made in the database shows in a brand new browser on its next load", async ({ browser }, info) => {
  // It edits wording every visitor reads, so it runs once: two at a time would restore each other's edit.
  test.skip(info.project.name !== "desktop", "desktop only");
  const db = testDb();
  const seeded = (JSON.parse(readFileSync("data/content/strings.json", "utf8")) as { key: string; text: string }[]).find((s) => s.key === "home.shop.heading")!.text;
  const edited = `${seeded} (edited)`;
  try {
    await db.uiString.update({ where: { key: "home.shop.heading" }, data: { text: edited } });
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 2, name: edited })).toBeVisible();
    await context.close();
  } finally {
    await db.uiString.update({ where: { key: "home.shop.heading" }, data: { text: seeded } });
  }
});

test("newsletter sign-up explains a bad address and keeps what was typed", async ({ page }) => {
  await page.goto("/");
  const field = page.getByLabel("Email address");
  await field.fill("not-an-email");
  await page.getByRole("button", { name: "Subscribe" }).click();
  await expect(page.locator("#newsletter-status")).toContainText("valid email");
  await expect(field).toHaveValue("not-an-email");
});

test("a menu opens with the keyboard and Escape returns focus to its button", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Sarees" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
});

test("choosing a state on the map selects it in the list, and the other way round", async ({ page }) => {
  await page.goto("/");
  const select = page.locator("#regions select");
  await select.scrollIntoViewIfNeeded();
  await page.locator("#regions").getByRole("button", { name: "Odisha", exact: true }).click();
  await expect(select).toHaveValue("Odisha");
  await select.selectOption("Assam");
  await expect(page.locator("#regions").getByRole("button", { name: "Assam", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("the header tightens when the page is scrolled and keeps its controls", async ({ page }) => {
  await page.goto("/");
  const header = page.locator("header").first();
  await expect(header).toHaveAttribute("data-compact", "false");
  await page.mouse.wheel(0, 600);
  await expect(header).toHaveAttribute("data-compact", "true");
  await expect(page.getByRole("link", { name: "HandloomHaat home" })).toBeVisible();
});

test("the header never makes the page scroll sideways at desktop widths", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) < 1000, "desktop only");
  await page.goto("/");
  // Both sides of each point where the header changes, and the sizes common on laptops.
  for (const width of [1024, 1279, 1280, 1366, 1439, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: `${width}px` }).toBeLessThanOrEqual(0);
    const header = page.locator("header").first();
    await expect(header.getByRole("link", { name: /bag/i })).toBeVisible();
    await expect(width < 1280 ? header.locator("summary").first() : header.getByRole("button", { name: "Sarees" })).toBeVisible();
    // No menu label wraps: every control in the row is one line tall (60px, as in the homepage wireframe).
    if (width >= 1280) {
      const tallest = await header.getByRole("navigation").locator("ul > li > *").evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().height)));
      expect(tallest, `${width}px`).toBeLessThanOrEqual(60);
    }
  }
});

test("a page that does not exist still shows the live header and footer", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("link", { name: "HandloomHaat home" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
});
