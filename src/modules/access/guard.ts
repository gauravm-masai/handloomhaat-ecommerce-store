import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";

/** Thrown when the actor may not do this now. Nothing has been changed. */
export class AccessDenied extends Error {
  constructor() {
    super("access denied");
    this.name = "AccessDenied";
  }
}

/** Read from the database on every call, so a change of role or status applies at once. */
export async function assertPermission(actorId: string, permission: string, db: Prisma.TransactionClient = getDb()): Promise<void> {
  const found = await db.staffUser.findFirst({
    where: { id: actorId, kind: "HUMAN", status: "ACTIVE", roles: { some: { role: { retiredAt: null, permissions: { some: { permission: { code: permission } } } } } } },
    select: { id: true },
  });
  if (!found) throw new AccessDenied();
}

export type AuditEntry = { action: string; target: string; before?: Prisma.InputJsonValue; after?: Prisma.InputJsonValue };

/** Written in the same transaction as the change. Never holds a password, a link or a token. */
export async function audit(tx: Prisma.TransactionClient, actorId: string, entry: AuditEntry): Promise<void> {
  const { action, target, before, after } = entry;
  await tx.auditLog.create({ data: { actorKind: "STAFF", actorId, action, target, changes: { before: before ?? null, after: after ?? null } } });
}
