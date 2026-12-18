// Creates the default roles and the sole Access Administrator. Run from the project root:
//   npm run setup:staff
// Safe to run again. It reads SEED_ADMIN_EMAIL, SEED_ADMIN_NAME and SEED_ADMIN_PASSWORD
// from .env, writes a strong password there when it is blank, and never prints it.
//   npm run setup:staff -- --reset-password
// sets the administrator's password to the one in .env: the database engineer's recovery
// step (PRD-02 J04). It also ends their sessions and any sign-in pause.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "../src/lib/db";
import { ROLE_CODES } from "../src/modules/access/permissions";
import { createAdministrator, createOutbox, seedRoles } from "../src/modules/access/setup";
import { passwordProblem } from "../src/modules/auth/rules";

if (existsSync(".env")) process.loadEnvFile(".env");

function saveToEnv(key: string, value: string) {
  const text = existsSync(".env") ? readFileSync(".env", "utf8") : "";
  const line = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=[^\\r\\n]*`, "m");
  writeFileSync(".env", pattern.test(text) ? text.replace(pattern, () => line) : `${text.replace(/\n*$/, "\n")}${line}\n`);
  process.env[key] = value;
}

try {
  const db = getDb();
  await seedRoles(db);
  console.log("Permissions, default roles and AI identities: ready");

  const email = process.env.SEED_ADMIN_EMAIL;
  if (!email) throw new Error("Set SEED_ADMIN_EMAIL in .env first.");
  if (!process.env.SEED_ADMIN_PASSWORD) {
    saveToEnv("SEED_ADMIN_PASSWORD", randomBytes(18).toString("base64url"));
    console.log("A new administrator password was written to .env (SEED_ADMIN_PASSWORD).");
  }
  const password = process.env.SEED_ADMIN_PASSWORD!;
  if (password.length < 16 || passwordProblem(password)) throw new Error("SEED_ADMIN_PASSWORD must be at least 16 characters and hard to guess.");
  const passwordHash = await hashPassword(password);

  const outcome = await createAdministrator(db, { email, name: process.env.SEED_ADMIN_NAME || "Access Administrator", passwordHash });
  console.log(outcome === "created" ? "Access Administrator: created" : "Access Administrator: already exists, left unchanged");

  // The Mail Outbox sign-in, only when SEED_OUTBOX_EMAIL is set. It reads simulated mail and nothing else.
  const outboxEmail = process.env.SEED_OUTBOX_EMAIL?.trim();
  if (outboxEmail) {
    if (!process.env.SEED_OUTBOX_PASSWORD) {
      saveToEnv("SEED_OUTBOX_PASSWORD", randomBytes(18).toString("base64url"));
      console.log("A new Mail Outbox password was written to .env (SEED_OUTBOX_PASSWORD).");
    }
    const outboxPassword = process.env.SEED_OUTBOX_PASSWORD!;
    if (outboxPassword.length < 16 || passwordProblem(outboxPassword)) throw new Error("SEED_OUTBOX_PASSWORD must be at least 16 characters and hard to guess.");
    const made = await createOutbox(db, { email: outboxEmail, passwordHash: await hashPassword(outboxPassword) });
    console.log(made === "created" ? "Mail Outbox sign-in: created" : "Mail Outbox sign-in: already exists, left unchanged");
  }

  if (process.argv.includes("--reset-password")) {
    const admin = await db.staffUser.findFirstOrThrow({ where: { roles: { some: { role: { code: ROLE_CODES.accessAdmin } } } }, select: { id: true } });
    await db.$transaction([
      db.staffAccount.updateMany({ where: { userId: admin.id, providerId: "credential" }, data: { password: passwordHash } }),
      db.staffSession.deleteMany({ where: { userId: admin.id } }),
      db.staffUser.update({ where: { id: admin.id }, data: { failedSignInCount: 0, lockedUntil: null } }),
      db.auditLog.create({ data: { actorKind: "SYSTEM", action: "staff.administrator_recovery", target: `staff:${admin.id}`, changes: {} } }),
    ]);
    console.log("Administrator password reset from .env.");
  }
  await db.$disconnect();
} catch (error) {
  console.error(error instanceof Error ? error.message.split("\n")[0] : "setup failed");
  process.exitCode = 1;
}
