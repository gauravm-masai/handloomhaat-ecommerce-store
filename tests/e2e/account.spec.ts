import { expect, test } from "@playwright/test";
import { registerShopper, removeShoppers } from "../support/shopper";

const made: string[] = [];
test.afterAll(async () => {
  await removeShoppers(made);
});

test("the account shell shows every section and marks the current one", async ({ page }) => {
  made.push(await registerShopper(page));
  const nav = page.getByRole("navigation", { name: "Account sections" });
  for (const name of ["Overview", "My orders", "Returns & exchanges", "Wishlist", "Membership", "Profile", "Addresses", "Measurements", "Preferences", "Password & security", "Help & tickets"]) {
    await expect(nav.getByRole("link", { name })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: /Welcome, Asha/ })).toBeVisible();
  await expect(page.getByText("No orders yet.")).toBeVisible();
  await nav.getByRole("link", { name: "Addresses" }).click();
  await expect(page).toHaveURL(/\/account\/addresses/);
  await expect(page.getByRole("navigation", { name: "Account sections" }).getByRole("link", { name: "Addresses" })).toHaveAttribute("aria-current", "page");
});

test("guests are sent to sign in from every account page", async ({ page }) => {
  for (const path of ["/account/profile", "/account/addresses", "/account/measurements", "/account/preferences", "/account/security"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?next=/);
  }
});

test("addresses: add, a second one, change the default, remove", async ({ page }) => {
  test.slow();
  made.push(await registerShopper(page));
  await page.goto("/account/addresses");
  await expect(page.getByText("You have no saved addresses yet.")).toBeVisible();

  const fill = async (name: string, line1: string, city: string) => {
    await page.getByLabel("Full name").fill(name);
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByLabel("Address line 1").fill(line1);
    await page.getByLabel("City").fill(city);
    await page.getByLabel("State").selectOption("Maharashtra");
    await page.getByLabel("PIN code").fill("411001");
  };

  await page.getByRole("link", { name: "+ Add address" }).click();
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Please fill in this field.").first()).toBeVisible();
  await fill("Asha Rao", "12 Lake Road", "Pune");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Address saved.")).toBeVisible();
  await expect(page.getByText("Default address")).toBeVisible();

  await page.getByRole("link", { name: "+ Add address" }).click();
  await fill("Meera Rao", "5 Hill View", "Mumbai");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByRole("heading", { name: "Meera Rao" })).toBeVisible();

  await page.getByRole("button", { name: "Make default" }).click();
  await expect(page.getByText("Default address updated.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meera Rao" })).toBeVisible();
  await expect(page.locator("li", { hasText: "Meera Rao" }).getByText("Default address")).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.locator("li", { hasText: "Meera Rao" }).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Address removed.")).toBeVisible();
  // The remaining address takes over as the default.
  await expect(page.locator("li", { hasText: "Asha Rao" }).getByText("Default address")).toBeVisible();
});

test("measurements: ten fields, named errors, saved and editable, no duplicate names", async ({ page }) => {
  test.slow();
  made.push(await registerShopper(page));
  await page.goto("/account/measurements?edit=new");
  await page.getByLabel("Profile name").fill("Asha");
  await page.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByText("Enter this measurement.").first()).toBeVisible();

  const values: Record<string, string> = { Bust: "36", Underbust: "40", Waist: "30", Shoulder: "14", Armhole: "16", "Sleeve length": "8", "Upper arm": "12", "Front neck depth": "6", "Back neck depth": "8", "Blouse length": "15" };
  for (const [label, v] of Object.entries(values)) await page.getByLabel(label, { exact: false }).first().fill(v);
  await page.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByText("Underbust cannot be larger than bust.")).toBeVisible();

  await page.getByLabel("Underbust").fill("31.25");
  await page.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByText("Measurements saved.")).toBeVisible();
  await expect(page.getByText("Bust 36″ · Waist 30″ · Shoulder 14″")).toBeVisible();

  await page.getByRole("link", { name: "View & edit" }).click();
  await expect(page.getByLabel("Underbust")).toHaveValue("31.25");
  await page.getByLabel("Waist").fill("31");
  await page.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByText("Bust 36″ · Waist 31″ · Shoulder 14″")).toBeVisible();

  await page.getByRole("link", { name: "+ New profile" }).click();
  await page.getByLabel("Profile name").fill("asha");
  for (const [label, v] of Object.entries(values)) await page.getByLabel(label, { exact: false }).first().fill(label === "Underbust" ? "31" : v);
  await page.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByText("You already have a profile with this name.")).toBeVisible();
});

test("preferences: each choice saves on its own and can be withdrawn", async ({ page }) => {
  made.push(await registerShopper(page));
  await page.goto("/account/preferences");
  const marketing = page.getByLabel("Email me optional offers");
  const ai = page.getByLabel("Allow AI features");
  const tryOn = page.getByLabel("Allow photo processing for virtual try-on");
  await expect(marketing).not.toBeChecked();
  await expect(ai).not.toBeChecked();
  await expect(tryOn).not.toBeChecked();

  await ai.check();
  await page.getByRole("button", { name: "Save choices" }).click();
  await expect(page.getByText("Your choices have been saved independently.")).toBeVisible();
  await page.reload();
  await expect(ai).toBeChecked();
  await expect(marketing).not.toBeChecked();
  await expect(tryOn).not.toBeChecked();
  await expect(page.getByText(/Agreed on/)).toBeVisible();

  await ai.uncheck();
  await marketing.check();
  await page.getByRole("button", { name: "Save choices" }).click();
  await expect(page.getByText("Your choices have been saved independently.")).toBeVisible();
  await page.reload();
  await expect(ai).not.toBeChecked();
  await expect(marketing).toBeChecked();
});

test("Use my location fills city, state and PIN code for the shopper to edit, and a failure leaves the form alone", async ({ page, context }) => {
  made.push(await registerShopper(page));
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 18.5204, longitude: 73.8567 });
  // A fake answer: the real lookup is tested elsewhere and sends a location to an outside service.
  let calls = 0;
  await page.route("**/api/location", (route) => {
    calls += 1;
    return calls === 1
      ? route.fulfill({ json: { kind: "found", place: { city: "Pune", state: "Maharashtra", pincode: "411001" } } })
      : route.fulfill({ status: 503, json: { kind: "unavailable" } });
  });
  await page.goto("/account/addresses");
  await page.getByRole("link", { name: "+ Add address" }).click();
  await page.getByLabel("Full name").fill("Asha Rao");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByText("Filled in your city, state and PIN code.")).toBeVisible();
  await expect(page.getByLabel("City")).toHaveValue("Pune");
  await expect(page.getByLabel("State")).toHaveValue("Maharashtra");
  await expect(page.getByLabel("PIN code")).toHaveValue("411001");
  // Editable, and what was typed elsewhere stays.
  await page.getByLabel("City").fill("Pimpri");
  await expect(page.getByLabel("Full name")).toHaveValue("Asha Rao");

  // A failed lookup says so and changes nothing.
  await page.getByLabel("PIN code").fill("411002");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "could not be found" })).toBeVisible();
  await expect(page.getByLabel("PIN code")).toHaveValue("411002");
});

test("a refused location permission leaves manual entry working", async ({ page, context }) => {
  made.push(await registerShopper(page));
  await context.clearPermissions();
  await page.goto("/account/addresses");
  await page.getByRole("link", { name: "+ Add address" }).click();
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /permission was refused|could not be found/ })).toBeVisible();
  await page.getByLabel("City").fill("Pune");
  await expect(page.getByLabel("City")).toHaveValue("Pune");
});
