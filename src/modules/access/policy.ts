// The access rules with no database. The role preview in the browser and the server
// use these same functions, so what is previewed is what is enforced.
import { DEFAULT_ROLES, PERMISSIONS } from "./permissions";

export type RoleGrant = { code: string; name: string; permissions: string[] };
export type EffectivePermission = { code: string; label: string; grantedBy: { role: string; scope: string }[] };

/** The union of the roles' permissions, each with every role that grants it and that role's scope. */
export function effectiveAccess(roles: RoleGrant[]): EffectivePermission[] {
  const found = new Map<string, EffectivePermission>();
  for (const role of roles) {
    const system = DEFAULT_ROLES.find((r) => r.code === role.code);
    for (const code of role.permissions) {
      const def = PERMISSIONS.get(code);
      if (!def) continue;
      const scope = system?.permissions.find((p) => p.code === code)?.scope ?? def.scope;
      const entry = found.get(code) ?? { code, label: def.label, grantedBy: [] };
      entry.grantedBy.push({ role: role.name, scope });
      found.set(code, entry);
    }
  }
  return [...found.values()];
}

/** A role's record scope: fixed for a default role, gathered from its grants for a custom one. */
export function roleScope(code: string, permissions: string[]): string {
  const system = DEFAULT_ROLES.find((r) => r.code === code);
  if (system) return system.scope;
  const scopes = [...new Set(permissions.map((p) => PERMISSIONS.get(p)?.scope).filter(Boolean))];
  return scopes.join(" · ") || "No records";
}

/** One spelling of a role name, so "Catalog  editor" and "catalog Editor" are the same name. */
export const roleNameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export const STAFF_IDLE_MS = 30 * 60_000;
export const STAFF_ABSOLUTE_MS = 8 * 60 * 60_000;

/** Staff sessions end after 30 minutes without activity and after 8 hours at most (PRD-02 J08). */
export function staffSessionExpired(session: { createdAt: Date; lastSeenAt: Date }, now: Date): boolean {
  return now.getTime() - session.createdAt.getTime() >= STAFF_ABSOLUTE_MS || now.getTime() - session.lastSeenAt.getTime() >= STAFF_IDLE_MS;
}
