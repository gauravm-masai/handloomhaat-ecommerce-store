// Development only: shows the newest set-password message for one staff email, as a shortcut.
// The Mail Outbox screen at /internal/mail shows every simulated message.
//   npm run staff:mail -- someone@handloomhaat.example
import { existsSync } from "node:fs";
import { getDb } from "../src/lib/db";

if (existsSync(".env")) process.loadEnvFile(".env");

const email = process.argv[2]?.trim().toLowerCase();
if (process.env.APP_ENV !== "development" || !email) {
  console.error(email ? "This runs only when APP_ENV=development." : "Usage: npm run staff:mail -- <staff email>");
  process.exitCode = 1;
} else {
  const db = getDb();
  const mail = await db.mailMessage.findFirst({ where: { recipient: email, template: "staff-set-password" }, orderBy: { createdAt: "desc" } });
  console.log(mail ? `${mail.subject}\n\n${mail.body}` : "No set-password message for that email.");
  await db.$disconnect();
}
