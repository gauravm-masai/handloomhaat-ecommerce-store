import { expect, test, type Page } from "@playwright/test";
import { testDb } from "../support/db";
import { newEmail, PASSWORD, registerShopper, removeShoppers } from "../support/shopper";

const ARUNA = "/products/aruna-kanjeevaram-saree";
const made: string[] = [];
const mint = (tag: string) => {
  const email = newEmail(tag);
  made.push(email);
  return email;
};
test.afterAll(async () => {
  await removeShoppers(made);
});

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

async function signIn(page: Page, email: string, password = PASSWORD, next = "") {
  await page.goto(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

// The page also has a hidden route announcer with role "alert"; the form's own message is the one inside the form.
const formAlert = (page: Page) => page.locator('form [role="alert"]');

const overflowOf = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of [1440]) {
  test(`sign in and create account have no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const url of ["/login", "/login?mode=register", "/forgot-password"]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      expect(await overflowOf(page)).toBeLessThanOrEqual(0);
    }
  });
}

test("the editorial picture is resolved from the placement on sign in, create account and recovery", async ({ page }) => {
  const db = testDb();
  const row = await db.placement.findFirstOrThrow({ where: { slot: "auth.editorial", active: true }, orderBy: { position: "asc" } });
  const product = await db.product.findUniqueOrThrow({ where: { code: row.targetRef }, include: { weaver: true } });
  for (const url of ["/login", "/login?mode=register", "/forgot-password"]) {
    await page.goto(url);
    const figure = page.locator("figure").filter({ hasText: product.name });
    await expect(figure).toBeVisible();
    await expect(figure.locator("img")).toBeVisible();
    await expect(figure.getByText(`Woven by ${product.weaver!.name}`)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await expect(page.locator("figure").getByText(`${product.state} / ${product.weave}`)).toBeVisible();
});

test("a guest is sent to sign in and comes back to the private page they asked for", async ({ page }) => {
  const email = await registerShopper(page, mint("back"));
  await signOut(page);

  await page.goto("/cart");
  await expect(page).toHaveURL(/\/login\?next=(%2F|\/)cart/);
  await signIn(page, email, PASSWORD, "/cart");
  await expect(page).toHaveURL(/\/cart$/);
});

test("a guest who adds to the bag signs in and returns to the same product", async ({ page }) => {
  const email = await registerShopper(page, mint("pdp"));
  await signOut(page);
  await page.goto(ARUNA);
  await page.getByRole("button", { name: /^Add to bag/ }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(ARUNA));
});

test("a destination on another site is ignored", async ({ page }) => {
  const email = await registerShopper(page, mint("evil"));
  await signOut(page);
  await signIn(page, email, PASSWORD, "https://evil.example/");
  await expect(page).toHaveURL(/\/account$/);
});

test("wrong password and unknown email get the same message and keep the email typed", async ({ page }) => {
  const email = await registerShopper(page, mint("wrong"));
  await signOut(page);
  await signIn(page, email, "Not-The-Password-1");
  const alert = formAlert(page);
  await expect(alert).toContainText("We could not sign you in");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(email);
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  const first = await alert.innerText();

  await signIn(page, "nobody.here@e2e-test.invalid", PASSWORD);
  await expect(formAlert(page)).toHaveText(first);
});

test("the password can be shown and hidden", async ({ page }) => {
  await page.goto("/login");
  const box = page.getByLabel("Password", { exact: true });
  await box.fill("secret-value");
  await expect(box).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(box).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(box).toHaveAttribute("type", "password");
});

test("create account names every problem, keeps what was typed and refuses a used email", async ({ page }) => {
  const email = mint("reg");
  await page.goto("/login?mode=register");
  await page.getByLabel("Full name").fill("Asha Rao");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByLabel("Confirm password").fill("password123");
  await page.getByLabel("Date of birth").fill("1990-04-12");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("That password is too common.")).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue("Asha Rao");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(email);
  await expect(page.getByLabel("Date of birth")).toHaveValue("1990-04-12");

  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill("Something-Else-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("The two passwords do not match.")).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { level: 1, name: "My account" })).toBeVisible();

  // The same email again, from a signed-out browser.
  await signOut(page);
  await registerShopperExpectingRefusal(page, email);
});

async function registerShopperExpectingRefusal(page: Page, email: string) {
  await page.goto("/login?mode=register");
  await page.getByLabel("Full name").fill("Someone Else");
  await page.getByLabel("Email", { exact: true }).fill(email.toUpperCase());
  await page.getByLabel("Date of birth").fill("1991-01-01");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("already has an account")).toBeVisible();
}

test("a future date of birth is refused", async ({ page }) => {
  await page.goto("/login?mode=register");
  await page.getByLabel("Full name").fill("Asha Rao");
  await page.getByLabel("Email", { exact: true }).fill(mint("future"));
  await page.getByLabel("Date of birth").fill("2999-01-01");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Your date of birth cannot be in the future.")).toBeVisible();
});

test("after signing out, Back does not bring the account page back, and private pages need sign-in", async ({ page }) => {
  await registerShopper(page, mint("out"));
  await signOut(page);
  await page.goBack();
  // The page is fetched again, finds no session and asks to sign in.
  await page.reload();
  await expect(page).toHaveURL(/\/login\?next=(%2F|\/)account/);
  for (const path of ["/cart", "/checkout", "/account"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
});

test("reset: the link reaches only the Mail Outbox, works once, and the old password stops working", async ({ page }) => {
  const email = await registerShopper(page, mint("reset"));
  await signOut(page);

  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  const sent = page.getByRole("status").filter({ hasText: "a reset link is on its way" });
  await expect(sent).toBeVisible();
  // The reply gives nothing away: an unknown email gets the same words.
  const words = await sent.innerText();
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill("ghost.nobody@e2e-test.invalid");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status").filter({ hasText: "a reset link is on its way" })).toHaveText(words);
  expect(await testDb().mailMessage.count({ where: { recipient: "ghost.nobody@e2e-test.invalid" } })).toBe(0);

  const mail = await testDb().mailMessage.findFirstOrThrow({ where: { recipient: email, template: "password-reset" } });
  const link = /(\/reset-password\?token=[\w-]+)/.exec(mail.body)![1];
  await page.goto(link);
  await page.getByLabel("New password").fill("Fresh-Kota-2027");
  await page.getByLabel("Confirm password").fill("Fresh-Kota-2027");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Your password is changed")).toBeVisible();

  await signIn(page, email, PASSWORD);
  await expect(formAlert(page)).toContainText("We could not sign you in");
  await signIn(page, email, "Fresh-Kota-2027");
  await expect(page).toHaveURL(/\/account$/);
  await signOut(page);

  // The same link a second time.
  await page.goto(link);
  await page.getByLabel("New password").fill("Third-Weave-2028");
  await page.getByLabel("Confirm password").fill("Third-Weave-2028");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("This link has expired or was already used.")).toBeVisible();
});

test("change password asks for the current one and signs out other devices", async ({ browser, page }) => {
  const email = await registerShopper(page, mint("change"));
  await page.goto("/account/security");
  const other = await browser.newContext();
  const phone = await other.newPage();
  await signIn(phone, email);
  await expect(phone).toHaveURL(/\/account$/);

  await page.getByLabel("Current password").first().fill("Wrong-Current-1");
  await page.getByLabel("New password").fill("Fresh-Kota-2027");
  await page.getByLabel("Confirm password").first().fill("Fresh-Kota-2027");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("That is not your current password.").first()).toBeVisible();

  await page.getByLabel("Current password").first().fill(PASSWORD);
  await page.getByLabel("New password").fill("Fresh-Kota-2027");
  await page.getByLabel("Confirm password").first().fill("Fresh-Kota-2027");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page).toHaveURL(/notice=password/);
  await expect(page.getByRole("status").filter({ hasText: "Other devices have been signed out." })).toBeVisible();
  // The other browser's session is gone.
  await phone.reload();
  await expect(phone).toHaveURL(/\/login/);
  await page.reload();
  await expect(page).toHaveURL(/\/account/);
  await other.close();
});

test("saving the profile changes the name", async ({ page }) => {
  await registerShopper(page, mint("profile"));
  await page.goto("/account/profile");
  await page.getByLabel("Full name").fill("Asha R. Rao");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Your details are saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Full name")).toHaveValue("Asha R. Rao");
  await page.getByLabel("Full name").fill("  ");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Enter your full name.")).toBeVisible();
});

test("closing the account tells the shopper what happens, then ends access and keeps the email taken", async ({ page }) => {
  const email = await registerShopper(page, mint("close"));
  await page.goto("/account/security");
  await expect(page.getByText(/cannot register again with the same email/)).toBeVisible();
  await expect(page.getByText(/deleted after 8 years/)).toBeVisible();

  await page.getByRole("button", { name: "Close my account" }).click();
  await expect(page.getByText("Tick the box to confirm.")).toBeVisible();
  await page.getByLabel("I understand").check();
  await page.getByLabel("Current password").last().fill("Wrong-Current-1");
  await page.getByRole("button", { name: "Close my account" }).click();
  await expect(page.getByText("That is not your current password.")).toBeVisible();

  await page.getByLabel("Current password").last().fill(PASSWORD);
  await page.getByLabel("I understand").check();
  await page.getByRole("button", { name: "Close my account" }).click();
  await expect(page).toHaveURL("/");

  await signIn(page, email);
  await expect(formAlert(page)).toContainText("We could not sign you in");
  await registerShopperExpectingRefusal(page, email);
});

test("a signed-in shopper opening the sign-in page goes straight on", async ({ page }) => {
  await registerShopper(page, mint("already"));
  await page.goto("/login?next=/cart");
  await expect(page).toHaveURL(/\/cart$/);
});
