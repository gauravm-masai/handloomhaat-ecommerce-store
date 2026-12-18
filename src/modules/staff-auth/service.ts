import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { APIError } from "better-auth/api";
import { getDb } from "@/lib/db";
import { ROLE_CODES } from "@/modules/access/permissions";
import { staffSessionExpired } from "@/modules/access/policy";
import { canonicalEmail, LOCK_MINUTES, MAX_FAILED_SIGN_INS, passwordProblem, RESET_LINK_MINUTES, type PasswordProblem } from "@/modules/auth/rules";
import { getStaffAuth } from "./auth";

const MINUTE = 60_000;
const LINK_PREFIX = "set-password:";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const baseUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Is this session still inside both limits? A live one is marked as just used; a stale one is deleted. */
export async function checkSession(sessionId: string, now = new Date()): Promise<boolean> {
  const db = getDb();
  const row = await db.staffSession.findUnique({ where: { id: sessionId }, select: { createdAt: true, updatedAt: true } });
  if (!row) return false;
  if (staffSessionExpired({ createdAt: row.createdAt, lastSeenAt: row.updatedAt }, now)) {
    await db.staffSession.deleteMany({ where: { id: sessionId } });
    return false;
  }
  // Written at most once a minute, to keep page reads cheap.
  if (now.getTime() - row.updatedAt.getTime() > MINUTE) await db.staffSession.updateMany({ where: { id: sessionId }, data: { updatedAt: now } });
  return true;
}

/** Every failure looks the same, so the answer never says whether an email has an account. */
export async function signInStaff(input: { email: string; password: string }, requestHeaders: Headers, now = new Date()): Promise<{ ok: true; staffId: string } | { ok: false }> {
  const db = getDb();
  const email = canonicalEmail(input.email);
  const staff = await db.staffUser.findUnique({ where: { email }, select: { id: true, status: true, kind: true, lockedUntil: true } });
  if (!staff || staff.status !== "ACTIVE" || (staff.kind !== "HUMAN" && staff.kind !== "OUTBOX")) return { ok: false };
  // While paused the password is not even checked.
  if (staff.lockedUntil && staff.lockedUntil > now) return { ok: false };

  try {
    await getStaffAuth().api.signInEmail({ body: { email, password: input.password }, headers: requestHeaders });
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
    const { failedSignInCount } = await db.staffUser.update({ where: { id: staff.id }, data: { failedSignInCount: { increment: 1 } }, select: { failedSignInCount: true } });
    if (failedSignInCount >= MAX_FAILED_SIGN_INS) {
      await db.staffUser.update({ where: { id: staff.id }, data: { failedSignInCount: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * MINUTE) } });
    }
    return { ok: false };
  }
  await db.staffUser.update({ where: { id: staff.id }, data: { failedSignInCount: 0, lockedUntil: null } });
  return { ok: true, staffId: staff.id };
}

/** What this person may do now, from their roles that are not retired. */
export async function staffPermissions(staffId: string): Promise<Set<string>> {
  const rows = await getDb().permission.findMany({
    where: { roles: { some: { role: { retiredAt: null, staff: { some: { staffUserId: staffId } } } } } },
    select: { code: true },
  });
  return new Set(rows.map((r) => r.code));
}

/** Who may be sent a set-password link: an active human who is not the administrator. */
export const linkEligible = { kind: "HUMAN", status: "ACTIVE", roles: { none: { role: { code: ROLE_CODES.accessAdmin } } } } as const;

/**
 * Put a new single-use link in the Mail Outbox, cancelling older ones. The link is never
 * returned, so whoever asked for it cannot see it. False when the account is not eligible.
 */
export async function sendSetPasswordLink(staffId: string, now = new Date()): Promise<boolean> {
  const db = getDb();
  const staff = await db.staffUser.findFirst({ where: { id: staffId, ...linkEligible }, select: { email: true, name: true } });
  if (!staff) return false;
  const token = randomBytes(32).toString("base64url");
  const link = `${baseUrl()}/internal/set-password?token=${token}`;
  await db.$transaction(async (tx) => {
    await tx.staffVerification.deleteMany({ where: { value: staffId, identifier: { startsWith: LINK_PREFIX } } });
    await tx.staffVerification.create({ data: { identifier: `${LINK_PREFIX}${hashToken(token)}`, value: staffId, expiresAt: new Date(now.getTime() + RESET_LINK_MINUTES * MINUTE) } });
    await tx.mailMessage.create({
      data: {
        eventKey: `staff-set-password:${randomUUID()}`,
        recipient: staff.email,
        template: "staff-set-password",
        subject: "Set your HandloomHaat staff password",
        body: `Hello ${staff.name},\n\nSet your staff password here:\n${link}\n\nThe link works once and expires in ${RESET_LINK_MINUTES} minutes.`,
      },
    });
  });
  return true;
}

export type LinkState = "valid" | "expired" | "invalid";

/** A used or replaced link is deleted, so it reads as invalid. */
export async function linkState(token: string, now = new Date()): Promise<LinkState> {
  const link = await getDb().staffVerification.findFirst({ where: { identifier: `${LINK_PREFIX}${hashToken(token)}` }, select: { expiresAt: true } });
  if (!link) return "invalid";
  return link.expiresAt > now ? "valid" : "expired";
}

export type SetPasswordResult = { ok: true } | { ok: false; reason: "link" | "current" | "confirm" | PasswordProblem };

const newPasswordProblem = (password: string, confirm: string) => passwordProblem(password) ?? (password === confirm ? null : ("confirm" as const));

/** Use a link once: save the password, end every session, clear any pause. */
export async function setPasswordFromLink(input: { token: string; password: string; confirm: string }, now = new Date()): Promise<SetPasswordResult> {
  const problem = newPasswordProblem(input.password, input.confirm);
  if (problem) return { ok: false, reason: problem };
  const db = getDb();
  const identifier = `${LINK_PREFIX}${hashToken(input.token)}`;
  const link = await db.staffVerification.findFirst({ where: { identifier, expiresAt: { gt: now } }, select: { value: true } });
  if (!link) return { ok: false, reason: "link" };
  const password = await (await getStaffAuth().$context).password.hash(input.password);

  return db.$transaction(async (tx): Promise<SetPasswordResult> => {
    // Deleting is the gate: of two requests using one link together, only one deletes a row.
    const used = await tx.staffVerification.deleteMany({ where: { identifier, expiresAt: { gt: now } } });
    if (used.count !== 1) return { ok: false, reason: "link" };
    if (!(await tx.staffUser.findFirst({ where: { id: link.value, ...linkEligible }, select: { id: true } }))) return { ok: false, reason: "link" };
    const saved = await tx.staffAccount.updateMany({ where: { userId: link.value, providerId: "credential" }, data: { password } });
    if (saved.count === 0) await tx.staffAccount.create({ data: { userId: link.value, accountId: link.value, providerId: "credential", password } });
    await tx.staffSession.deleteMany({ where: { userId: link.value } });
    await tx.staffUser.update({ where: { id: link.value }, data: { emailVerified: true, failedSignInCount: 0, lockedUntil: null } });
    return { ok: true };
  });
}

/** A signed-in change: needs the current password and ends the other sessions. Not for the administrator. */
export async function changeStaffPassword(staffId: string, input: { current: string; password: string; confirm: string }, keepSessionId: string): Promise<SetPasswordResult> {
  const problem = newPasswordProblem(input.password, input.confirm);
  if (problem) return { ok: false, reason: problem };
  const db = getDb();
  if (!(await db.staffUser.findFirst({ where: { id: staffId, ...linkEligible }, select: { id: true } }))) return { ok: false, reason: "current" };
  const account = await db.staffAccount.findFirst({ where: { userId: staffId, providerId: "credential" }, select: { id: true, password: true } });
  const context = await getStaffAuth().$context;
  if (!account?.password || !(await context.password.verify({ hash: account.password, password: input.current }))) return { ok: false, reason: "current" };
  const password = await context.password.hash(input.password);
  await db.$transaction([
    db.staffAccount.update({ where: { id: account.id }, data: { password } }),
    db.staffSession.deleteMany({ where: { userId: staffId, id: { not: keepSessionId } } }),
  ]);
  return { ok: true };
}
