// The Access Administrator's journey in a real browser, signing in with the account in .env.
// The staff and roles it makes are fictional and removed afterwards.
import { expect, test, type Page } from "@playwright/test";
import { testDb } from "../support/db";
import { purgeStaff } from "../support/staff";

const marker = `e2e${Date.now()}`;
const staffEmail = `nila.${marker}@staff-test.invalid`;
const roleName = `Catalog Editor ${marker}`;
const PASSWORD = "Weave-Silk-2026";

// The agreed scope is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");
test.describe.configure({ mode: "serial" });
test.afterAll(async () => {
  await purgeStaff(testDb(), marker);
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
const signInAsAdmin = async (page: Page) => {
  await signIn(page, process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!);
  await expect(page.getByRole("heading", { name: "Staff accounts" })).toBeVisible();
};
const dialog = (page: Page) => page.getByRole("dialog");
const close = (page: Page) => dialog(page).getByRole("button", { name: "Close" }).click();

test("a guest on any internal address is sent to sign-in", async ({ page }) => {
  for (const url of ["/internal/access/staff", "/internal/access", "/internal/access/nothing", "/internal/anything/at/all", "/internal/set-password"]) {
    await page.goto(url);
    await expect(page, url).toHaveURL(/\/internal$/);
  }
  await signIn(page, `nobody.${marker}@staff-test.invalid`, "wrong-password-x");
  await expect(page.locator("form [role=alert]")).toContainText("Sign-in unsuccessful");
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByRole("contentinfo")).toHaveCount(1);
});

test("sign-in always goes home; once signed in, a real address opens and an unknown one goes home", async ({ page }) => {
  await page.goto("/internal/access/roles");
  await page.getByLabel("Staff email").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Password", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/internal\/access\/staff$/);
  await page.goto("/internal/access/roles");
  await expect(page.getByRole("heading", { name: "Roles & permissions" })).toBeVisible();
  for (const url of ["/internal", "/internal/access", "/internal/access/nothing", "/internal/anything"]) {
    await page.goto(url);
    await expect(page, url).toHaveURL(/\/internal\/access\/staff$/);
  }
});

test("create staff, assign two roles, remove them, deactivate and reactivate", async ({ page }) => {
  await signInAsAdmin(page);
  await page.getByRole("button", { name: "＋ Add staff account" }).click();
  await dialog(page).getByLabel("Full name").fill("Nila Test");
  await dialog(page).getByLabel("Staff email").fill(staffEmail);
  await dialog(page).getByRole("button", { name: "Create account" }).click();
  await expect(dialog(page).getByRole("heading", { name: "Nila Test" })).toBeVisible();

  await dialog(page).getByRole("button", { name: "Manage roles" }).click();
  await dialog(page).getByLabel("Catalog Manager").check();
  await dialog(page).getByLabel("Marketing & Loyalty Manager").check();
  await dialog(page).getByRole("button", { name: "Save roles" }).click();
  // The detail view returns only once the save has finished.
  await expect(dialog(page).getByRole("button", { name: "Edit details" })).toBeVisible();
  await expect(dialog(page).getByText("Change base prices")).toBeVisible();
  await expect(dialog(page).getByText("Create coupons")).toBeVisible();

  await page.reload();
  await expect(dialog(page).getByText("Create coupons")).toBeVisible();
  await dialog(page).getByRole("button", { name: "Manage roles" }).click();
  await dialog(page).getByLabel("Marketing & Loyalty Manager").uncheck();
  await dialog(page).getByRole("button", { name: "Save roles" }).click();
  // The detail view returns only once the save has finished.
  await expect(dialog(page).getByRole("button", { name: "Edit details" })).toBeVisible();
  await expect(dialog(page).getByText("Create coupons")).toHaveCount(0);
  await expect(dialog(page).getByText("Change base prices")).toBeVisible();

  await dialog(page).getByRole("button", { name: "Deactivate account" }).click();
  await dialog(page).getByRole("button", { name: "Deactivate account" }).click();
  await expect(dialog(page).getByText("● Inactive")).toBeVisible();
  await dialog(page).getByRole("button", { name: "Reactivate account" }).click();
  await dialog(page).getByRole("button", { name: "Reactivate account" }).click();
  await expect(dialog(page).getByText("● Active")).toBeVisible();
  await close(page);

  // The same email again points at the account that exists.
  await page.getByRole("button", { name: "＋ Add staff account" }).click();
  await dialog(page).getByLabel("Full name").fill("Second Person");
  await dialog(page).getByLabel("Staff email").fill(staffEmail);
  await dialog(page).getByRole("button", { name: "Create account" }).click();
  await dialog(page).getByRole("button", { name: "View existing account" }).click();
  await expect(dialog(page).getByRole("heading", { name: "Nila Test" })).toBeVisible();
});

test("create, edit and retire a custom role; inspect the agents; sign out", async ({ page }) => {
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Roles & permissions" }).click();
  await page.getByRole("button", { name: "＋ Create role" }).click();
  await dialog(page).getByLabel("Role name").fill(roleName);
  await dialog(page).getByLabel("View catalog").check();
  await dialog(page).getByLabel("Edit catalog").check();
  await dialog(page).getByRole("button", { name: "Create role" }).click();
  await expect(dialog(page).getByText("✓ Edit catalog")).toBeVisible();
  await expect(dialog(page).getByText("✓ Publish catalog")).toHaveCount(0);

  await dialog(page).getByRole("button", { name: "Edit permissions" }).click();
  await dialog(page).getByLabel("Edit catalog").uncheck();
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect(dialog(page).getByText("✓ Edit catalog")).toHaveCount(0);

  await dialog(page).getByRole("button", { name: "Retire role" }).click();
  await dialog(page).getByLabel("Assignment decision").selectOption("remove");
  await dialog(page).getByRole("button", { name: "Retire role" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.getByLabel("Type").selectOption("Retired");
  await expect(page.getByRole("cell", { name: roleName, exact: true })).toBeVisible();

  await page.getByRole("link", { name: "AI agents" }).click();
  await expect(page.getByRole("heading", { name: "AI Finance Agent" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "AI Customer Support Agent" })).toBeVisible();

  await page.locator("header button").click();
  await dialog(page).getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/internal$/);
  await page.goto("/internal/access/roles");
  await expect(page).toHaveURL(/\/internal$/);
});

test("a new staff member sets a password from the link once and is refused access management", async ({ page }) => {
  const db = testDb();
  await signInAsAdmin(page);
  await page.getByLabel("Search by name, email or ID").fill(staffEmail);
  await page.getByRole("button", { name: "Manage Nila Test" }).click();
  await dialog(page).getByRole("button", { name: "Send set-password link" }).click();
  await dialog(page).getByRole("button", { name: "Send link" }).click();
  await expect(dialog(page).getByRole("button", { name: "Edit details" })).toBeVisible();
  const mail = await db.mailMessage.findFirstOrThrow({ where: { recipient: staffEmail }, orderBy: { createdAt: "desc" } });
  const link = new URL(/https?:\S+/.exec(mail.body)![0]);

  await page.context().clearCookies();
  await page.goto(`${link.pathname}${link.search}`);
  await page.getByLabel("New password").fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Set password" }).click();
  await expect(page.getByText("Your password is set.")).toBeVisible();
  await page.goto(`${link.pathname}${link.search}`);
  await expect(page.locator("main [role=alert]")).toContainText("not valid");

  // They still hold the Catalog Manager role, so they land in the catalogue.
  await page.goto("/internal/access/roles");
  await page.getByLabel("Staff email").fill(staffEmail);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/internal\/catalog\/products$/);
  await page.goto("/internal");
  await expect(page).toHaveURL(/\/internal\/catalog\/products$/);
  await page.goto("/internal/access/roles");
  await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
});

test("the staff screens do not scroll sideways, and give screenshots at 1280 and 1440", async ({ page }, info) => {
  await signInAsAdmin(page);
  for (const width of [360, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, url] of [["staff", "/internal/access/staff"], ["roles", "/internal/access/roles"], ["agents", "/internal/access/agents"]]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} at ${width}`).toBeLessThanOrEqual(0);
      if (width >= 1280) await page.screenshot({ path: info.outputPath(`${name}-${width}.png`) });
    }
  }
  await page.context().clearCookies();
  await page.goto("/internal");
  await page.screenshot({ path: info.outputPath("sign-in-1440.png") });
});
