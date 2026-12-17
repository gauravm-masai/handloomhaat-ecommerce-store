// The stylist in a browser. The AI's reply is faked at the network edge; sign-in,
// the page, the bag and the conversation kept in the tab are real.
import { expect, test } from "@playwright/test";
import { testDb } from "../support/db";
import { registerShopper, removeShoppers } from "../support/shopper";

const made: string[] = [];
test.afterAll(async () => {
  await removeShoppers(made);
});

test("a guest is asked to sign in", async ({ page }) => {
  await page.goto("/stylist");
  await expect(page.getByRole("main").getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=%2Fstylist");
  await expect(page.getByLabel("Message the stylist")).toHaveCount(0);
});

test("asks, keeps the conversation across pages, and adds a pick to the bag", async ({ page }) => {
  test.slow(); // many round trips to the hosted database
  made.push(await registerShopper(page));
  const db = testDb();
  const product = await db.product.findFirstOrThrow({
    where: { status: "PUBLISHED", memberOnly: false, productType: "kurta", variants: { every: { active: true } } },
    orderBy: { code: "asc" },
    select: { id: true, code: true, slug: true, name: true, variants: { select: { sku: true } } },
  });
  const card = {
    id: product.id, code: product.code, slug: product.slug, href: `/products/${product.slug}`, name: product.name, meta: "Test", price: "₹1", priceFrom: false,
    pricePaise: 100, image: null, sku: product.variants.length === 1 ? product.variants[0].sku : null, stitchable: false, mismatches: [],
  };
  await page.route("**/api/stylist", (route) =>
    route.fulfill({ json: { kind: "answer", reply: "Here is one to start with.", prefs: { budget: 5000, occasion: "Festive" }, cards: [card], look: false, total: null, left: 19, limit: 20 } }),
  );

  await page.goto("/stylist");
  // Asking the AI needs the saved AI choice; Send stays off until it is given.
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  await page.getByLabel(/use AI styling suggestions/).check();
  await page.getByLabel("Message the stylist").fill("Something festive under 5000");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log").getByText("Here is one to start with.")).toBeVisible();
  await expect(page.getByText("19 of 20 messages left today")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Under ₹5,000" })).toBeVisible();

  // To the product and back: the conversation is still in the tab.
  await page.getByRole("heading", { name: product.name }).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(product.slug));
  await page.getByRole("link", { name: "Style this with AI" }).click();
  await expect(page.getByRole("log").getByText("Something festive under 5000")).toBeVisible();
  await expect(page.getByLabel("Message the stylist")).toHaveValue(`Build a look around ${product.name}.`);

  if (card.sku) {
    await page.getByRole("button", { name: "Add to bag" }).click();
    await expect(page.getByText("Added to your bag.")).toBeVisible();
    await expect(page.getByRole("log").getByText("Something festive under 5000")).toBeVisible();
  }

  // No sideways scrolling.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  // A reload forgets everything.
  await page.reload();
  await expect(page.getByText("Something festive under 5000")).toHaveCount(0);
});
