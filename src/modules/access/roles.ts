// Roles and what they grant. Default roles are read-only; only custom ones change.
import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "./guard";
import { DEFAULT_ROLES, GRANTABLE_CODES } from "./permissions";
import { roleNameKey, roleScope } from "./policy";

export type RoleType = "Default" | "Custom" | "Retired";

export type RoleView = {
  id: string;
  code: string;
  name: string;
  type: RoleType;
  scope: string;
  assignable: boolean;
  note: string | null;
  permissions: string[];
  staff: { id: string; name: string; status: "ACTIVE" | "DEACTIVATED" }[];
};

/** Every role: the defaults in PRD order, then custom and retired ones by name. */
export async function listRoles(actorId: string): Promise<RoleView[]> {
  await assertPermission(actorId, "access.permission.view");
  const rows = await getDb().role.findMany({
    select: {
      id: true,
      code: true,
      name: true,
      isSystem: true,
      retiredAt: true,
      permissions: { select: { permission: { select: { code: true } } } },
      staff: { where: { staffUser: { kind: "HUMAN" } }, select: { staffUser: { select: { id: true, name: true, status: true } } }, orderBy: { staffUser: { name: "asc" } } },
    },
    orderBy: { name: "asc" },
  });
  const order = (code: string) => {
    const i = DEFAULT_ROLES.findIndex((r) => r.code === code);
    return i < 0 ? DEFAULT_ROLES.length : i;
  };
  return rows
    .sort((a, b) => order(a.code) - order(b.code))
    .map((r) => {
      const system = DEFAULT_ROLES.find((d) => d.code === r.code);
      // Kept in the catalogue's order, so a role reads the same way every time.
      const held = new Set(r.permissions.map((p) => p.permission.code));
      const permissions = system ? system.permissions.map((p) => p.code).filter((c) => held.has(c)) : [...held].sort();
      return {
        id: r.id,
        code: r.code,
        name: r.name,
        type: r.isSystem ? "Default" : r.retiredAt ? "Retired" : "Custom",
        scope: roleScope(r.code, permissions),
        assignable: !r.retiredAt && (system ? system.assignable : true),
        note: system?.note ?? null,
        permissions,
        staff: r.staff.map((s) => s.staffUser),
      };
    });
}

const roleSchema = z.object({
  name: z.string().transform((v) => v.trim().replace(/\s+/g, " ")).pipe(z.string().min(1).max(48)),
  permissions: z.array(z.string()).max(100),
});

export type RoleResult = { ok: true; id: string } | { ok: false; problem: "name" | "duplicate" | "permission" | "locked" | "changed" | "replacement" };

/**
 * Create a custom role (no id) or change one. Every assignee gets the new grants on
 * their next action, because grants are read from the database each time.
 */
export async function saveRole(actorId: string, roleId: string | null, raw: unknown): Promise<RoleResult> {
  const parsed = roleSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "name" };
  const { name } = parsed.data;
  const permissions = [...new Set(parsed.data.permissions)].sort();
  if (!permissions.every((p) => GRANTABLE_CODES.has(p))) return { ok: false, problem: "permission" };
  if (roleId && !z.uuid().safeParse(roleId).success) return { ok: false, problem: "locked" };

  return getDb().$transaction(async (tx): Promise<RoleResult> => {
    await assertPermission(actorId, "access.role.manage", tx);
    // One role edit at a time, so two people cannot both take the same name.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('access.role'))`;
    let before: Prisma.InputJsonValue | undefined;
    if (roleId) {
      await tx.$queryRaw`SELECT id FROM role WHERE id = ${roleId}::uuid FOR UPDATE`;
      const role = await tx.role.findUnique({ where: { id: roleId }, select: { name: true, isSystem: true, retiredAt: true, permissions: { select: { permission: { select: { code: true } } } } } });
      if (!role || role.isSystem || role.retiredAt) return { ok: false, problem: "locked" };
      before = { name: role.name, permissions: role.permissions.map((p) => p.permission.code).sort() };
    }
    const others = await tx.role.findMany({ where: roleId ? { id: { not: roleId } } : {}, select: { name: true } });
    if (others.some((o) => roleNameKey(o.name) === roleNameKey(name))) return { ok: false, problem: "duplicate" };
    const grants = await tx.permission.findMany({ where: { code: { in: permissions } }, select: { id: true } });
    if (grants.length !== permissions.length) return { ok: false, problem: "permission" };

    const id = roleId
      ? (await tx.role.update({ where: { id: roleId }, data: { name }, select: { id: true } })).id
      : (await tx.role.create({ data: { code: `custom_${randomUUID()}`, name }, select: { id: true } })).id;
    await tx.rolePermission.deleteMany({ where: { roleId: id } });
    await tx.rolePermission.createMany({ data: grants.map((g) => ({ roleId: id, permissionId: g.id })) });
    await audit(tx, actorId, { action: roleId ? "role.update" : "role.create", target: `role:${id}`, before, after: { name, permissions } });
    return { ok: true, id };
  });
}

const retireSchema = z.object({
  /** A role to move people to, or null to remove this role without replacing it. */
  replacementId: z.uuid().nullable(),
  /** The staff the administrator was shown. If the list has changed, they must decide again. */
  affected: z.array(z.uuid()).max(1000),
});

export async function retireRole(actorId: string, roleId: string, raw: unknown): Promise<RoleResult> {
  const parsed = retireSchema.safeParse(raw);
  if (!parsed.success || !z.uuid().safeParse(roleId).success) return { ok: false, problem: "replacement" };
  const { replacementId, affected } = parsed.data;
  if (replacementId === roleId) return { ok: false, problem: "replacement" };

  return getDb().$transaction(async (tx): Promise<RoleResult> => {
    await assertPermission(actorId, "access.role.manage", tx);
    await tx.$queryRaw`SELECT id FROM role WHERE id = ${roleId}::uuid FOR UPDATE`;
    const role = await tx.role.findUnique({ where: { id: roleId }, select: { name: true, isSystem: true, retiredAt: true, staff: { select: { staffUserId: true } } } });
    if (!role || role.isSystem || role.retiredAt) return { ok: false, problem: "locked" };
    const holders = role.staff.map((s) => s.staffUserId);
    if (holders.length !== affected.length || !holders.every((h) => affected.includes(h))) return { ok: false, problem: "changed" };

    let replacement: { name: string } | null = null;
    if (replacementId) {
      await tx.$queryRaw`SELECT id FROM role WHERE id = ${replacementId}::uuid FOR SHARE`;
      replacement = await tx.role.findFirst({
        where: { id: replacementId, retiredAt: null, OR: [{ isSystem: false }, { code: { in: DEFAULT_ROLES.filter((d) => d.assignable).map((d) => d.code) } }] },
        select: { name: true },
      });
      if (!replacement) return { ok: false, problem: "replacement" };
      // Someone who already holds the replacement is not given it twice.
      await tx.staffRole.createMany({ data: holders.map((staffUserId) => ({ staffUserId, roleId: replacementId })), skipDuplicates: true });
    }
    await tx.staffRole.deleteMany({ where: { roleId } });
    await tx.role.update({ where: { id: roleId }, data: { retiredAt: new Date() } });
    for (const staffId of holders) {
      await audit(tx, actorId, { action: "staff.roles", target: `staff:${staffId}`, before: { removed: role.name }, after: { added: replacement?.name ?? null } });
    }
    await audit(tx, actorId, { action: "role.retire", target: `role:${roleId}`, before: { name: role.name, assigned: holders.length }, after: { replacement: replacement?.name ?? null } });
    return { ok: true, id: roleId };
  });
}
