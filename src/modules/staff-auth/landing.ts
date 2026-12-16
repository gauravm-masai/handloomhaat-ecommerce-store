// The internal area's addresses and each person's home page. Pure, so it is tested directly.
// Pages and actions still check permissions themselves.

export const SIGN_IN_PATH = "/internal";
export const NO_ACCESS_PATH = "/internal/no-access";
export const PASSWORD_PATH = "/internal/set-password";

/** The workspaces that exist, in navigation order. Add each new one here when it is built. */
const WORKSPACES = [{ permission: "access.staff.manage", home: "/internal/access/staff" }];

/** Where sign-in takes someone, whatever address they started from. */
export function landingPath(permissions: ReadonlySet<string>): string {
  return WORKSPACES.find((w) => permissions.has(w.permission))?.home ?? NO_ACCESS_PATH;
}
