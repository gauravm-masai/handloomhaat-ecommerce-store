import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { getStaffAuth, STAFF_COOKIE_PREFIX } from "./auth";
import { SIGN_IN_PATH } from "./landing";
import { checkSession } from "./service";

export type Staff = { id: string; name: string; email: string; sessionId: string; roles: { code: string; name: string }[]; permissions: Set<string> };

/**
 * The signed-in staff member with their grants read now, or null. Read again on every
 * request, so a removed role or a deactivation applies to the very next action.
 */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const session = await getStaffAuth().api.getSession({ headers: await headers() });
  if (!session || !(await checkSession(session.session.id))) return null;
  const user = await getDb().staffUser.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      kind: true,
      roles: { where: { role: { retiredAt: null } }, select: { role: { select: { code: true, name: true, permissions: { select: { permission: { select: { code: true } } } } } } } },
    },
  });
  // The Mail Outbox account signs in here too; its only grant is reading simulated mail.
  if (!user || user.status !== "ACTIVE" || (user.kind !== "HUMAN" && user.kind !== "OUTBOX")) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    sessionId: session.session.id,
    roles: user.roles.map((r) => ({ code: r.role.code, name: r.role.name })),
    permissions: new Set(user.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.code))),
  };
});

/** A signed-in staff member, or a redirect to sign-in that says when a session has ended. */
export async function requireStaff(): Promise<Staff> {
  const staff = await getStaff();
  if (staff) return staff;
  const hadSession = (await cookies()).getAll().some((c) => c.name.includes(`${STAFF_COOKIE_PREFIX}.session_token`));
  redirect(hadSession ? `${SIGN_IN_PATH}?expired=1` : SIGN_IN_PATH);
}
