import { expect, test } from "@playwright/test";
import { registerShopper, removeShoppers } from "../support/shopper";

// Offers blouse stitching.
const STUDIO = "/products/nimbu-kota-doria-saree/customise";
// Offers a custom colour.
const COLOUR = "/products/rimjhim-kota-doria-saree/customise";
const READY = "/products/haldi-mangalagiri-kurta"; // offers neither stitching nor a custom colour

const MEASURES: Record<string, string> = {
  Bust: "36", Underbust: "32", Waist: "30", Shoulder: "14.5", Armhole: "17",
  "Sleeve length": "12", "Upper arm": "11", "Front neck depth": "6", "Back neck depth": "7.25", "Blouse length": "15",
};

const made: string[] = [];
test.afterAll(async () => {
  await removeShoppers(made);
});

test("a guest is sent to sign in and a ready piece goes back to its page", async ({ page }) => {
  await page.goto(STUDIO);
  await expect(page).toHaveURL(/\/login\?next=/);
  made.push(await registerShopper(page, undefined, STUDIO));
  await expect(page).toHaveURL(/customise/);
  await page.goto(`${READY}/customise`);
  await expect(page).toHaveURL(new RegExp(`${READY}$`));
});

test("stitching asks for measurements, adds the fee, saves them to the bag and can be edited", async ({ page }) => {
  made.push(await registerShopper(page, undefined, STUDIO));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const steps = page.getByRole("list", { name: "Customisation steps" });
  if (await steps.getByRole("button", { name: /Colour/ }).count()) await steps.getByRole("button", { name: /Stitching/ }).click();

  await page.getByLabel(/Add blouse stitching/).check();
  await expect(page.getByRole("group", { name: "Price summary" }).or(page.getByLabel("Price summary")).getByText("Blouse stitching")).toBeVisible();

  // Missing measurements block the review step and say which.
  await page.getByRole("button", { name: /^Continue to Review/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "need attention" })).toBeVisible();

  for (const [label, value] of Object.entries(MEASURES)) {
    const field = page.getByLabel(label, { exact: true });
    if (await field.count()) await field.fill(value);
  }
  await page.getByLabel("Special instructions (optional)").fill("Add hooks please");
  await page.getByRole("button", { name: /^Continue to Review/ }).click();
  await expect(page.getByRole("heading", { name: "Review your choices" })).toBeVisible();
  await page.getByRole("button", { name: /^Add to bag/ }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByText("Measurements saved")).toBeVisible();

  // Checkout no longer asks for measurements already given.
  await page.goto("/checkout");
  await expect(page.getByRole("group", { name: /Measurements for/ })).toHaveCount(0);

  // Edit reopens the studio with the saved choices; closing leaves the line as it was.
  await page.goto("/cart");
  await page.getByRole("button", { name: /^Edit choices for/ }).click();
  await page.getByRole("link", { name: /Change measurements or use a photo in the studio/ }).first().click();
  await expect(page).toHaveURL(/line=/);
  await expect(page.getByLabel(/Add blouse stitching/)).toBeChecked();
  await page.getByRole("link", { name: /Close without saving/ }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByText("Measurements saved")).toBeVisible();
});

test("removing stitching in the studio drops its fee and measurements", async ({ page }) => {
  made.push(await registerShopper(page, undefined, STUDIO));
  const steps = page.getByRole("list", { name: "Customisation steps" });
  if (await steps.getByRole("button", { name: /Colour/ }).count()) await steps.getByRole("button", { name: /Stitching/ }).click();
  await page.getByLabel(/Add blouse stitching/).check();
  await page.getByLabel(/Add blouse stitching/).uncheck();
  await expect(page.getByText("Includes an unstitched blouse piece")).toBeVisible();
  await expect(page.getByLabel("Bust", { exact: true })).toHaveCount(0);
});

for (const width of [1440]) {
  test(`the studio has no horizontal overflow at ${width}px`, async ({ page }) => {
    made.push(await registerShopper(page, undefined, STUDIO));
    await page.setViewportSize({ width, height: 900 });
    await page.goto(STUDIO);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("the bag's Edit dialog previews the price, blocks stitching without measurements and Cancel changes nothing", async ({ page }) => {
  made.push(await registerShopper(page, undefined, STUDIO));
  await page.goto("/products/nimbu-kota-doria-saree");
  await page.getByRole("button", { name: /^Add to bag/ }).first().click();
  await expect(page.getByText("Added to your bag.")).toBeVisible();
  await page.goto("/cart");
  await page.getByRole("button", { name: /^Edit choices for/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: /^Edit / })).toBeVisible();

  // Stitching needs measurements, which this plain line does not have: the dialog says so and cannot save.
  await dialog.getByLabel("Add blouse stitching").check();
  await expect(dialog.getByText(/needs your measurements/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Save changes" })).toBeDisabled();
  await expect(dialog.getByText(/Line total/)).toContainText("Delivery by");

  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText(/Blouse stitching:/)).toHaveCount(0);
});

test("an AI colour preview is asked for on purpose, labelled as AI, and dropped when the colour changes", async ({ page }) => {
  // A fake answer: no real AI call, and nothing to pay for.
  const pixel = "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
  await page.route("**/api/colour-preview", (route) =>
    route.fulfill({ json: { kind: "preview", image: `data:image/jpeg;base64,${pixel}`, left: 19, limit: 20 } }),
  );
  made.push(await registerShopper(page, undefined, COLOUR));
  await expect(page.getByRole("heading", { name: "Choose your shade" })).toBeVisible();

  // Nothing is offered until a colour is chosen.
  await expect(page.getByRole("button", { name: "Show an AI preview" })).toHaveCount(0);
  const palette = page.getByRole("group", { name: "Shades from the maker" }).getByRole("button");
  await palette.first().click();

  // The day's allowance is shown before the first preview, and asking needs the saved AI choice first.
  await expect(page.getByText("20 of 20 AI messages left today.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Show an AI preview" })).toBeDisabled();
  await expect(page.getByText("Tick the AI box above to ask for a preview.")).toBeVisible();
  await page.getByLabel(/Allow AI features/).check();
  await page.getByRole("button", { name: "Show an AI preview" }).click();
  await expect(page.getByText("AI-generated preview in", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("19 of 20 AI messages left today.").first()).toBeVisible();
  await expect(page.getByText("may not be accurate").first()).toBeVisible();

  // A different colour drops the picture.
  await palette.nth(1).click();
  await expect(page.getByText("AI-generated preview in", { exact: false })).toHaveCount(0);
});
