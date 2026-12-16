// Removes what the staff tests made. The audit log can only be added to, so its
// entries about these fictional records stay.
import type { PrismaClient } from "../../src/generated/prisma/client";

export async function purgeStaff(db: PrismaClient, marker: string) {
  const users = await db.staffUser.findMany({ where: { email: { contains: marker } }, select: { id: true, email: true } });
  const ids = users.map((u) => u.id);
  await db.staffVerification.deleteMany({ where: { value: { in: ids } } });
  await db.mailMessage.deleteMany({ where: { recipient: { contains: marker } } });
  await db.staffUser.deleteMany({ where: { id: { in: ids } } });
  // Sessions, accounts and assignments go with the user; custom roles carry the marker too.
  await db.role.deleteMany({ where: { isSystem: false, name: { contains: marker } } });
}
