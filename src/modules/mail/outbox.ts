import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { when } from "@/modules/finance/format";

// The Mail Outbox: simulated emails saved by checkout, password resets and staff set-up.
// Read only. Only the Mail Outbox account, holding `mail.read`, may read them.

const PAGE_SIZE = 20;
const page = z.coerce.number().int().min(1).max(10_000).catch(1);
const search = z.string().trim().max(80).catch("");
const filter = z.object({ search, page });

/** The one reader of this table. Human staff are refused, whatever roles they hold. */
async function assertMailReader(actorId: string): Promise<void> {
  const found = await getDb().staffUser.findFirst({
    where: { id: actorId, kind: "OUTBOX", status: "ACTIVE", roles: { some: { role: { retiredAt: null, permissions: { some: { permission: { code: "mail.read" } } } } } } },
    select: { id: true },
  });
  if (!found) throw new AccessDenied();
}

export async function listMail(actorId: string, raw: unknown) {
  await assertMailReader(actorId);
  const f = filter.parse(raw);
  const has = { contains: f.search, mode: "insensitive" as const };
  const where: Prisma.MailMessageWhereInput = f.search ? { OR: [{ recipient: has }, { subject: has }, { template: has }] } : {};
  const db = getDb();
  const total = await db.mailMessage.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(f.page, pages);
  const rows = await db.mailMessage.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (current - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: { id: true, recipient: true, template: true, subject: true, body: true, createdAt: true },
  });
  return {
    filter: { search: f.search, page: current },
    total,
    pages,
    rows: rows.map((m) => ({ id: m.id, recipient: m.recipient, template: m.template, subject: m.subject, body: m.body, atLabel: when(m.createdAt) })),
  };
}
