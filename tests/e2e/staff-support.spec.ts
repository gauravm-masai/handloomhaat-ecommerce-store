// The Human Support journey in a real browser: a shopper sends a ticket with a PDF,
// an executive takes it, opens the file, asks a question and adds a note, and the
// shopper sees the question but not the note. Both people are fictional and removed.
import { expect, test } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { createClient } from "@supabase/supabase-js";
import { testDb } from "../support/db";
import { registerShopper, removeShoppers } from "../support/shopper";
import { purgeStaff } from "../support/staff";

const marker = `e2esupport${Date.now()}`;
const email = `nila.${marker}@staff-test.invalid`;
const PASSWORD = "Weave-Silk-2026";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
const made: string[] = [];

// The agreed scope for staff screens is desktop, so the journey runs once.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "desktop only");

test.beforeAll(async () => {
  const db = testDb();
  const role = await db.role.findUniqueOrThrow({ where: { code: "human_support" }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: "Nila Test", email, emailVerified: true, roles: { create: { roleId: role.id } } }, select: { id: true } });
  await db.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(PASSWORD) } });
});

test.afterAll(async () => {
  const db = testDb();
  const keys = (await db.ticketAttachment.findMany({ where: { ticket: { customer: { email: { in: made } } } }, select: { objectKey: true } })).map((a) => a.objectKey);
  if (keys.length) await createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!).storage.from("handloomhaat-support").remove(keys);
  await db.mailMessage.deleteMany({ where: { recipient: { in: made } } });
  // Shoppers first: their tickets point at the executive.
  await removeShoppers(made);
  await purgeStaff(db, marker);
});

test("an executive takes a ticket, asks a question and keeps a note private", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const shopper = await browser.newPage();
  const shopperEmail = await registerShopper(shopper);
  made.push(shopperEmail);
  const sent = await shopper.request.post("/api/support/tickets", {
    multipart: { requestKey: `${marker}-1`, topic: "SAFETY", text: `Dye rubbed off ${marker}`, attachment: { name: "photo.pdf", mimeType: "application/pdf", buffer: PDF } },
  });
  expect(sent.ok()).toBe(true);

  await page.goto("/internal");
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/internal\/support\/tickets$/);

  await page.getByLabel("Search ticket, order, customer or subject").fill(marker);
  await page.getByRole("button", { name: "Apply" }).click();
  // Wait for the filtered page, or its late arrival undoes the next click.
  await expect(page).toHaveURL(new RegExp(marker));
  const noOverflow = async () => {
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    }
  };
  await noOverflow();
  await page.getByRole("link", { name: `Dye rubbed off ${marker}` }).click();
  await expect(page.getByText("Safety complaint")).toBeVisible();
  await noOverflow();

  await page.getByRole("button", { name: "Take this ticket" }).click();
  await expect(page.getByText("Owner: you")).toBeVisible();

  const file = await page.getByRole("link", { name: /photo\.pdf/ }).getAttribute("href");
  const opened = await page.request.get(file!);
  expect(opened.status()).toBe(200);
  expect(opened.headers()["content-type"]).toBe("application/pdf");
  // The shopper's session is not a staff session.
  expect((await shopper.request.get(file!)).status()).toBe(401);

  await page.getByLabel("Type").selectOption("note");
  await page.getByLabel("Message").fill("Internal only: check the dye lot");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Private note saved.")).toBeVisible();

  await page.getByLabel("Type").selectOption("request");
  await page.getByLabel("Message").fill("Please send a photo in daylight");
  await page.getByRole("button", { name: "Ask the customer" }).click();
  await expect(page.getByText("Waiting for customer", { exact: true })).toBeVisible();

  await shopper.goto("/help");
  await shopper.getByRole("button", { name: "View conversation" }).click();
  const dialog = shopper.getByRole("dialog");
  await expect(dialog.getByText("Please send a photo in daylight")).toBeVisible();
  await expect(dialog.getByText("Internal only")).toHaveCount(0);

  // The shopper answers with a file; the executive sees both and can open it.
  await dialog.getByLabel("Add a reply").fill("Here it is in daylight");
  await dialog.getByLabel(/Add a photo or PDF/).setInputFiles({ name: "daylight.pdf", mimeType: "application/pdf", buffer: PDF });
  await dialog.getByRole("button", { name: "Send reply" }).click();
  await expect(dialog.getByLabel("Add a reply")).toHaveValue(""); // the send has finished
  await expect(dialog.getByRole("listitem").filter({ hasText: "Here it is in daylight" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Here it is in daylight")).toBeVisible();
  await expect(page.getByRole("link", { name: /daylight\.pdf/ })).toBeVisible();
  await expect(page.getByText("In progress", { exact: true })).toBeVisible();

  // Resolve, then the shopper rates it and reopens it under the same number.
  await page.getByLabel("Resolution summary (the customer reads this)").fill("We checked the dye and sent care steps.");
  await page.getByRole("button", { name: "Resolve ticket" }).click();
  await expect(page.getByText("Resolved", { exact: true }).first()).toBeVisible();
  await noOverflow();
  await shopper.reload();
  await shopper.getByRole("button", { name: "View conversation" }).click();
  await expect(dialog.getByText("Resolved · We checked the dye and sent care steps.")).toBeVisible();
  await dialog.getByRole("button", { name: "Submit rating" }).click();
  await expect(dialog.getByRole("button", { name: "Submit rating" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Reopen issue" }).click();
  await expect(dialog.getByLabel("Add a reply")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Take this ticket" })).toBeVisible();
  await expect(page.getByText("Customer rating: 5/5")).toBeVisible();

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await noOverflow();
  // Refused values are never saved, so the shared settings are left as they were.
  await page.getByLabel("Packing wait (minutes)").fill("5");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Check the marked values. Nothing was saved.")).toBeVisible();
  await shopper.close();
});
