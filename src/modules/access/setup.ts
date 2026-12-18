// Puts the permissions, the default roles, the two AI identities and the one Access
// Administrator in the database. Safe to run again: it keeps existing passwords,
// assignments and custom roles.
import type { PrismaClient } from "@/generated/prisma/client";
import { DEFAULT_ROLES, PERMISSIONS, ROLE_CODES } from "./permissions";

const AI_IDENTITIES = [
  { email: "ai.support@handloomhaat.invalid", name: "AI Customer Support Agent", role: ROLE_CODES.aiSupport },
  { email: "ai.finance@handloomhaat.invalid", name: "AI Finance Agent", role: ROLE_CODES.aiFinance },
];

export async function seedRoles(db: PrismaClient): Promise<void> {
  await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('access.setup'))`;
      await tx.permission.createMany({ data: [...PERMISSIONS.values()].map((p) => ({ code: p.code, description: p.label })), skipDuplicates: true });
      await tx.role.createMany({ data: DEFAULT_ROLES.map((r) => ({ code: r.code, name: r.name, isSystem: true })), skipDuplicates: true });
      const permissionId = new Map((await tx.permission.findMany()).map((p) => [p.code, p.id]));
      const roleId = new Map((await tx.role.findMany({ where: { isSystem: true } })).map((r) => [r.code, r.id]));
      // Default roles are defined by code, so their grants are made to match it exactly.
      for (const role of DEFAULT_ROLES) {
        const id = roleId.get(role.code)!;
        const wanted = role.permissions.map((p) => permissionId.get(p.code)!);
        await tx.rolePermission.deleteMany({ where: { roleId: id, permissionId: { notIn: wanted } } });
        await tx.rolePermission.createMany({ data: wanted.map((w) => ({ roleId: id, permissionId: w })), skipDuplicates: true });
      }
      for (const agent of AI_IDENTITIES) {
        const user =
          (await tx.staffUser.findUnique({ where: { email: agent.email }, select: { id: true } })) ??
          (await tx.staffUser.create({ data: { email: agent.email, name: agent.name, kind: "AI_AGENT" }, select: { id: true } }));
        await tx.staffRole.createMany({ data: [{ staffUserId: user.id, roleId: roleId.get(agent.role)! }], skipDuplicates: true });
      }
    },
    { timeout: 60_000 },
  );
}

/**
 * Creates the Mail Outbox sign-in (kind OUTBOX, only the mail.read role) when none exists with
 * this email. An existing one is left exactly as it is, including its password.
 */
export async function createOutbox(db: PrismaClient, input: { email: string; passwordHash: string }): Promise<"created" | "exists"> {
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('access.setup'))`;
      const email = input.email.trim().toLowerCase();
      const existing = await tx.staffUser.findUnique({ where: { email }, select: { kind: true } });
      if (existing) {
        if (existing.kind !== "OUTBOX") throw new Error("That email already belongs to another staff account.");
        return "exists";
      }
      const role = await tx.role.findUniqueOrThrow({ where: { code: ROLE_CODES.outbox }, select: { id: true } });
      const user = await tx.staffUser.create({ data: { email, name: "Mail Outbox", kind: "OUTBOX", emailVerified: true }, select: { id: true } });
      await tx.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: input.passwordHash } });
      await tx.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
      await tx.auditLog.create({ data: { actorKind: "SYSTEM", action: "staff.create_outbox", target: `staff:${user.id}`, changes: { after: { roles: [ROLE_CODES.outbox], kind: "OUTBOX" } } } });
      return "created";
    },
    { timeout: 30_000 },
  );
}

/** Creates the sole administrator when there is none. An existing one is left exactly as it is. */
export async function createAdministrator(db: PrismaClient, input: { email: string; name: string; passwordHash: string }): Promise<"created" | "exists"> {
  return db.$transaction(
    async (tx) => {
      // One at a time, so two runs together cannot make two administrators.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('access.setup'))`;
      const role = await tx.role.findUniqueOrThrow({ where: { code: ROLE_CODES.accessAdmin }, select: { id: true } });
      if (await tx.staffRole.findFirst({ where: { roleId: role.id } })) return "exists";
      const email = input.email.trim().toLowerCase();
      if (await tx.staffUser.findUnique({ where: { email } })) throw new Error("That email already belongs to another staff account.");
      const user = await tx.staffUser.create({ data: { email, name: input.name.trim(), emailVerified: true }, select: { id: true } });
      await tx.staffAccount.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: input.passwordHash } });
      await tx.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
      await tx.auditLog.create({
        data: { actorKind: "SYSTEM", action: "staff.create_administrator", target: `staff:${user.id}`, changes: { after: { roles: [ROLE_CODES.accessAdmin], status: "ACTIVE" } } },
      });
      return "created";
    },
    { timeout: 30_000 },
  );
}
