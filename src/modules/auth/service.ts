import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getStrings } from "@/modules/content/strings";
import { getAuth } from "./auth";
import {
  LOCK_MINUTES,
  MAX_FAILED_SIGN_INS,
  RESET_LINK_MINUTES,
  addYears,
  canonicalEmail,
  isEmail,
  istDate,
  parseBirthDate,
  passwordProblem,
  type BirthDateProblem,
  type PasswordProblem,
} from "./rules";

// The rules of shopper accounts. Actions call these with the shopper taken from
// the session; none of them trusts an ID, a role or a status from the browser.
// `now` is a parameter so tests can move the clock.

const MINUTE = 60_000;
const RESET_PREFIX = "reset-password:";
const DEFAULT_ERASE_YEARS = 8;

export type SignInResult = { ok: true } | { ok: false };

/** Empty or malformed entries, reported per field before any account is looked up. */
export function signInProblems(input: { email: string; password: string }): Record<string, string> {
  const problems: Record<string, string> = {};
  const email = input.email.trim();
  if (!email) problems.email = "error.email.required";
  else if (!isEmail(canonicalEmail(email))) problems.email = "error.email";
  if (!input.password) problems.password = "error.password.required";
  return problems;
}

/**
 * Sign in. Every failure looks the same (wrong password, no such email, closed
 * account, paused account), so the answer never says whether an email has an account.
 */
export async function signIn(input: { email: string; password: string }, requestHeaders: Headers, now = new Date()): Promise<SignInResult> {
  const db = getDb();
  const email = canonicalEmail(input.email);
  const customer = await db.customer.findUnique({ where: { email }, select: { id: true, status: true, lockedUntil: true } });
  if (!customer || customer.status !== "ACTIVE") return { ok: false };
  // While paused the password is not even checked, so guessing during the pause learns nothing.
  if (customer.lockedUntil && customer.lockedUntil > now) return { ok: false };

  try {
    await getAuth().api.signInEmail({ body: { email, password: input.password }, headers: requestHeaders });
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
    await recordFailure(customer.id, now);
    return { ok: false };
  }
  await db.customer.update({ where: { id: customer.id }, data: { failedSignInCount: 0, lockedUntil: null } });
  return { ok: true };
}

/** Count one failure; on the tenth in a row, pause the account and start counting again afterwards. */
async function recordFailure(customerId: string, now: Date) {
  const db = getDb();
  // The increment is one statement, so two simultaneous wrong guesses are both counted.
  const { failedSignInCount } = await db.customer.update({
    where: { id: customerId },
    data: { failedSignInCount: { increment: 1 } },
    select: { failedSignInCount: true },
  });
  if (failedSignInCount >= MAX_FAILED_SIGN_INS) {
    await db.customer.update({ where: { id: customerId }, data: { failedSignInCount: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * MINUTE) } });
  }
}

// Shape only: each field is a bounded string. What is wrong with its content is worked out below, all at once.
export const registerSchema = z.object({
  name: z.string().max(100),
  email: z.string().max(254),
  birthDate: z.string().max(20),
  password: z.string().max(1000),
  confirm: z.string().max(1000),
});

export type RegisterField = "name" | "email" | "birthDate" | "password" | "confirm";
export type RegisterProblem =
  | "name"
  | "email"
  | "taken"
  | `birthDate.${BirthDateProblem}`
  | `password.${PasswordProblem}`
  | "confirm"
  | "confirmRequired";
export type RegisterResult = { ok: true } | { ok: false; problems: Partial<Record<RegisterField, RegisterProblem>> };

/** Create a shopper account and sign them in. An email that ever had an account, open or closed, is refused. */
export async function register(raw: unknown, requestHeaders: Headers, now = new Date()): Promise<RegisterResult> {
  const parsed = registerSchema.safeParse(raw);
  // Too long to be a real entry: say so on the name rather than hand back a vague failure.
  if (!parsed.success) return { ok: false, problems: { name: "name" } };
  const { name, birthDate, password, confirm } = parsed.data;
  const email = canonicalEmail(parsed.data.email);
  const problems: Partial<Record<RegisterField, RegisterProblem>> = {};

  if (!name.trim()) problems.name = "name";
  if (!isEmail(email)) problems.email = "email";
  const born = parseBirthDate(birthDate, istDate(now));
  if (!born.ok) problems.birthDate = `birthDate.${born.problem}`;
  const weak = passwordProblem(password);
  if (weak) problems.password = `password.${weak}`;
  if (!confirm) problems.confirm = "confirmRequired";
  else if (!weak && password !== confirm) problems.confirm = "confirm";
  if (Object.keys(problems).length || !born.ok) return { ok: false, problems };

  // Closed accounts stay in this table, so this check also covers them.
  const db = getDb();
  if (await db.customer.findUnique({ where: { email }, select: { id: true } })) return { ok: false, problems: { email: "taken" } };

  try {
    await getAuth().api.signUpEmail({ body: { name: name.trim(), email, password, birthDate: born.date }, headers: requestHeaders });
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
    // Two sign-ups for one email at once: the database's unique key lets exactly one through.
    if (await db.customer.findUnique({ where: { email }, select: { id: true } })) return { ok: false, problems: { email: "taken" } };
    throw error;
  }
  await sendWelcomeMail(email, name.trim());
  return { ok: true };
}

/**
 * One welcome message to the Mail Outbox when an account is created. It has no link and
 * no secret, and its key is unique to the shopper, so it can never be sent twice. The
 * account already exists by now, so a failure here is logged and never undoes it.
 */
async function sendWelcomeMail(email: string, name: string): Promise<void> {
  try {
    const db = getDb();
    const customer = await db.customer.findUnique({ where: { email }, select: { id: true } });
    if (!customer) return;
    await db.mailMessage.createMany({
      data: [
        {
          eventKey: `welcome:${customer.id}`,
          recipient: email,
          template: "welcome",
          subject: "Welcome to HandloomHaat",
          body: `Hello ${name},\n\nYour HandloomHaat account is ready. Explore sarees by weave, region and the weaver who made them.\n\nYou can also join our membership from your account, free, to earn points on eligible orders.`,
        },
      ],
      skipDuplicates: true,
    });
  } catch (error) {
    console.error("welcome mail was not saved", error instanceof Error ? error.message : "unknown error");
  }
}

/** The mail's link base. Set APP_URL in production; local development falls back to port 3000. */
const baseUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Ask for a reset link. The caller always shows the same reply, so nothing here
 * says whether the email has an account. The link goes only to the Mail Outbox
 * table; it is never returned. A new request cancels the older links.
 */
export async function requestPasswordReset(rawEmail: string, now = new Date()): Promise<void> {
  const db = getDb();
  const email = canonicalEmail(rawEmail);
  const customer = await db.customer.findUnique({ where: { email }, select: { id: true, status: true } });
  if (!customer || customer.status !== "ACTIVE") return;

  const s = await getStrings();
  // Only a fingerprint of the token is stored, so a copy of the table cannot be used to reset anyone.
  const token = randomBytes(32).toString("base64url");
  const link = `${baseUrl()}/reset-password?token=${token}`;
  await db.$transaction(async (tx) => {
    await tx.customerVerification.deleteMany({ where: { value: customer.id, identifier: { startsWith: RESET_PREFIX } } });
    await tx.customerVerification.create({
      data: { identifier: `${RESET_PREFIX}${hashToken(token)}`, value: customer.id, expiresAt: new Date(now.getTime() + RESET_LINK_MINUTES * MINUTE) },
    });
    await tx.mailMessage.create({
      data: {
        eventKey: `password-reset:${randomUUID()}`,
        recipient: email,
        template: "password-reset",
        subject: s.text("mail.reset.subject"),
        body: s.text("mail.reset.body", { link, minutes: RESET_LINK_MINUTES }),
      },
    });
  });
}

export type ResetResult = { ok: true } | { ok: false; reason: "link" | `password.${PasswordProblem}` | "confirm" };

/** Use a reset link once: set the new password, end every session, clear any pause. */
export async function resetPassword(input: { token: string; password: string; confirm: string }, now = new Date()): Promise<ResetResult> {
  const weak = passwordProblem(input.password);
  if (weak) return { ok: false, reason: `password.${weak}` };
  if (input.password !== input.confirm) return { ok: false, reason: "confirm" };

  const db = getDb();
  const identifier = `${RESET_PREFIX}${hashToken(input.token)}`;
  const link = await db.customerVerification.findFirst({ where: { identifier, expiresAt: { gt: now } }, select: { value: true } });
  if (!link) return { ok: false, reason: "link" };
  const hash = await (await getAuth().$context).password.hash(input.password);

  return db.$transaction(async (tx): Promise<ResetResult> => {
    // Deleting is the gate: when two requests use one link together, only one deletes a row and wins.
    const used = await tx.customerVerification.deleteMany({ where: { identifier, expiresAt: { gt: now } } });
    if (used.count !== 1) return { ok: false, reason: "link" };
    const customer = await tx.customer.findUnique({ where: { id: link.value }, select: { status: true } });
    if (customer?.status !== "ACTIVE") return { ok: false, reason: "link" };
    await tx.customerAccount.updateMany({ where: { userId: link.value, providerId: "credential" }, data: { password: hash } });
    await tx.customerSession.deleteMany({ where: { userId: link.value } });
    await tx.customer.update({ where: { id: link.value }, data: { failedSignInCount: 0, lockedUntil: null } });
    return { ok: true };
  });
}

/** Does the shopper's current password match? Used before a password change or closing the account. */
async function passwordMatches(customerId: string, password: string): Promise<boolean> {
  const account = await getDb().customerAccount.findFirst({ where: { userId: customerId, providerId: "credential" }, select: { password: true } });
  if (!account?.password) return false;
  return (await getAuth().$context).password.verify({ hash: account.password, password });
}

export type ClosureResult =
  | { ok: true }
  | { ok: false; reason: "password" | "confirm" | "open-orders" };

/**
 * Close (deactivate) an account. The shopper's row is locked first, so an order
 * confirmed at the same moment cannot slip past the check. Nothing is erased:
 * the email stays taken, orders and invoices stay, and the erase-after date is set.
 */
export async function closeAccount(customerId: string, input: { password: string; confirmed: boolean }, now = new Date()): Promise<ClosureResult> {
  if (!input.confirmed) return { ok: false, reason: "confirm" };
  if (!(await passwordMatches(customerId, input.password))) return { ok: false, reason: "password" };

  const db = getDb();
  const years = await eraseAfterYears();
  return db.$transaction(async (tx): Promise<ClosureResult> => {
    await tx.$queryRaw`SELECT id FROM customer WHERE id = ${customerId}::uuid FOR UPDATE`;
    const open =
      (await tx.order.count({ where: { customerId, status: { in: ["PLACED", "PACKED", "SHIPPED"] } } })) +
      (await tx.returnRequest.count({ where: { orderItem: { order: { customerId } }, status: { in: ["REQUESTED", "PICKED_UP", "RECEIVED", "ACCEPTED"] } } })) +
      (await tx.refundRequest.count({ where: { order: { customerId }, status: { in: ["REQUESTED", "PENDING_REVIEW", "PROCESSING"] } } }));
    if (open > 0) return { ok: false, reason: "open-orders" };
    await tx.customer.update({
      where: { id: customerId },
      data: { status: "DEACTIVATED", deactivatedAt: now, eraseAfter: addYears(istDate(now), years) },
    });
    await tx.customerSession.deleteMany({ where: { userId: customerId } });
    return { ok: true };
  });
}

/** How long a closed account's data is kept: the setting `privacy.eraseAfterYears`, eight when missing. */
export async function eraseAfterYears(): Promise<number> {
  const row = await getDb().setting.findUnique({ where: { key: "privacy.eraseAfterYears" }, select: { value: true } });
  const parsed = z.number().int().min(1).max(50).safeParse(row?.value);
  return parsed.success ? parsed.data : DEFAULT_ERASE_YEARS;
}

export type AccountSummary = { name: string; email: string; birthDate: string; memberSince: string };

export async function getAccountSummary(customerId: string): Promise<AccountSummary | null> {
  const c = await getDb().customer.findUnique({ where: { id: customerId }, select: { name: true, email: true, birthDate: true, createdAt: true } });
  if (!c) return null;
  return { name: c.name, email: c.email, birthDate: c.birthDate.toISOString().slice(0, 10), memberSince: istDate(c.createdAt) };
}

export const profileSchema = z.object({ name: z.string().trim().min(1).max(100) });

export async function updateProfile(customerId: string, raw: unknown): Promise<{ ok: true } | { ok: false }> {
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) return { ok: false };
  await getDb().customer.update({ where: { id: customerId }, data: { name: parsed.data.name } });
  return { ok: true };
}
