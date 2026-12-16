import sharp from "sharp";
import { expect, test } from "@playwright/test";
import { registerShopper, removeShoppers } from "../support/shopper";

// The AI reply is stubbed, so no picture leaves the machine and nothing is billed.
// The photo is a plain synthetic rectangle.
const PRODUCT = "mayil-kanjeevaram-saree";
const made: string[] = [];
test.afterAll(async () => {
  await removeShoppers(made);
});

test("a guest is asked to sign in and can go back to shopping", async ({ page }) => {
  await page.goto(`/products/${PRODUCT}`);
  await page.getByRole("link", { name: "Try it on" }).click();
  await expect(page.getByText("Sign in to try on a saree.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Sign in" })).toHaveAttribute("href", /next=%2Ftry-on/);
  await expect(page.getByRole("link", { name: "Back to shopping" })).toBeVisible();
});

test("an adult consents, uploads, previews and adds to the bag without the picture", async ({ page }) => {
  made.push(await registerShopper(page));
  const picture = await sharp({ create: { width: 600, height: 900, channels: 3, background: "#777777" } }).jpeg().toBuffer();
  let sent = 0;
  await page.route("**/api/try-on", async (route) => {
    sent += 1;
    await route.fulfill({ json: { kind: "preview", image: `data:image/jpeg;base64,${picture.toString("base64")}`, left: 4, limit: 5 } });
  });
  await page.goto(`/try-on?product=${PRODUCT}`);

  const consent = page.getByRole("checkbox", { name: "I agree to use my photo for this try-on session." });
  const file = page.getByLabel("Choose your photo");
  await expect(consent).not.toBeChecked();
  await expect(file).toBeDisabled();
  await consent.check();
  await file.setInputFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer: picture });
  await page.getByRole("button", { name: "Preview on me" }).click();
  await expect(page.getByText("Your preview is ready.")).toBeVisible();
  await expect(page.getByText("4 of 5 previews left today")).toBeVisible();
  expect(sent).toBe(1);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `test-results/try-on-${test.info().project.name}.png`, fullPage: true });

  await page.getByRole("button", { name: /^Add to bag/ }).click();
  await expect(page.getByText("Added to your bag. No picture goes with it.")).toBeVisible();

  await consent.uncheck();
  await expect(page.getByRole("img", { name: "Your selected photo" })).toHaveCount(0);
  await expect(page.getByText("AI illustration", { exact: true })).toHaveCount(0);
});
