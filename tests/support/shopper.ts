// A fresh shopper for a browser test, made through the real Create account form,
// and removed afterwards with everything they bought.
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { purgeShopper, testDb } from "./db";

export const PASSWORD = "Weave-Silk-2026";

export const newEmail = (tag = "shopper") => `${tag}.${randomUUID().slice(0, 8)}@e2e-test.invalid`;

export async function registerShopper(page: Page, email = newEmail(), next = "/account"): Promise<string> {
  await page.goto(`/login?mode=register&next=${encodeURIComponent(next)}`);
  await page.getByLabel("Full name").fill("Asha Rao");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Date of birth").fill("1990-04-12");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return email;
}

export async function removeShoppers(emails: string[]) {
  const db = testDb();
  for (const email of emails) {
    const customer = await db.customer.findUnique({ where: { email }, select: { id: true } });
    if (!customer) continue;
    await purgeShopper(db, customer.id);
    await db.customerVerification.deleteMany({ where: { value: customer.id } });
    await db.customer.delete({ where: { id: customer.id } });
  }
}
