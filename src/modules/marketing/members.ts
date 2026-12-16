import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { getLoyaltyConfig } from "@/modules/loyalty/config";
import { addMonths, allocateRedemption, availablePoints, istYear, istYearRange, lotsOf, tierForSpend, tierProgress, tierRank, TIERS, type Tier } from "@/modules/loyalty/rules";
import { getStatement, runLoyaltyWork } from "@/modules/loyalty/service";
import { adjustInput } from "./rules";

const GRANT = "marketing.loyalty.manage";
export const MEMBER_PAGE = 10;

/** This calendar year's qualifying spend per membership. */
async function yearSpends(db: Prisma.TransactionClient, now: Date) {
  const { start, end } = istYearRange(istYear(now));
  const rows = await db.pointsEntry.groupBy({ by: ["membershipId"], where: { createdAt: { gte: start, lt: end } }, _sum: { qualifyingSpendPaise: true } });
  return new Map(rows.map((r) => [r.membershipId, Number(r._sum.qualifyingSpendPaise ?? 0n)]));
}

/** Memberships at this tier or above. */
export async function tierMembers(db: Prisma.TransactionClient, tier: Tier, now: Date): Promise<Set<string>> {
  const all = await db.membership.findMany({ select: { id: true } });
  const spends = await yearSpends(db, now);
  const config = await getLoyaltyConfig();
  return new Set(all.filter((m) => tierRank(tierForSpend(spends.get(m.id) ?? 0, config)) >= tierRank(tier)).map((m) => m.id));
}

const memberCode = (membershipId: string) => `MB-${membershipId.slice(0, 8).toUpperCase()}`;

async function pointsOf(db: Prisma.TransactionClient, membershipId: string, now: Date) {
  const entries = await db.pointsEntry.findMany({ where: { membershipId }, select: { id: true, kind: true, points: true, sourceLotId: true, expiresAt: true, createdAt: true } });
  const lots = lotsOf(entries, now);
  return { lots, balance: availablePoints(lots) };
}

export async function listMembers(actorId: string, filter: { search: string; tier: string; page: number }) {
  await assertPermission(actorId, GRANT);
  const db = getDb();
  const now = new Date();
  const [all, spends, config] = await Promise.all([
    db.membership.findMany({ orderBy: [{ joinedAt: "desc" }, { id: "asc" }], select: { id: true, customer: { select: { name: true } } } }),
    yearSpends(db, now),
    getLoyaltyConfig(),
  ]);
  const members = all.map((m) => ({ id: m.id, code: memberCode(m.id), name: m.customer.name, spendPaise: spends.get(m.id) ?? 0, tier: tierForSpend(spends.get(m.id) ?? 0, config) }));
  const counts = TIERS.map((tier) => ({ tier, count: members.filter((m) => m.tier === tier).length }));
  const wanted = filter.search.trim().toLowerCase();
  const found = members.filter((m) => (!filter.tier || m.tier === filter.tier) && `${m.name} ${m.code}`.toLowerCase().includes(wanted));
  const pages = Math.max(1, Math.ceil(found.length / MEMBER_PAGE));
  const page = Math.min(Math.max(1, Math.trunc(filter.page) || 1), pages);
  const rows = await Promise.all(found.slice((page - 1) * MEMBER_PAGE, page * MEMBER_PAGE).map(async (m) => ({ ...m, points: (await pointsOf(db, m.id, now)).balance })));
  return { counts, rows, page, pages, total: found.length };
}

const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export async function memberStatement(actorId: string, membershipId: string) {
  await assertPermission(actorId, GRANT);
  if (!isUuid(membershipId)) return null;
  const db = getDb();
  const now = new Date();
  const membership = await db.membership.findUnique({ where: { id: membershipId }, select: { id: true, customer: { select: { name: true } } } });
  if (!membership) return null;
  const [config, spends, statement, points, adjusted] = await Promise.all([
    getLoyaltyConfig(),
    yearSpends(db, now),
    getStatement(db, membershipId, 200),
    pointsOf(db, membershipId, now),
    db.pointsEntry.findMany({ where: { membershipId, actorId: { not: null } }, select: { id: true, actorId: true } }),
  ]);
  const staff = await db.staffUser.findMany({ where: { id: { in: adjusted.flatMap((a) => a.actorId ?? []) } }, select: { id: true, name: true } });
  const by = new Map(adjusted.map((a) => [a.id, staff.find((s) => s.id === a.actorId)?.name ?? null]));
  const spendPaise = spends.get(membershipId) ?? 0;
  return {
    membershipId,
    code: memberCode(membershipId),
    name: membership.customer.name,
    spendPaise,
    progress: tierProgress(spendPaise, config),
    balance: points.balance,
    pointValuePaise: config.pointValuePaise,
    entries: statement.map((e) => ({ ...e, at: e.at.toISOString(), by: by.get(e.id) ?? null })),
  };
}
export type MemberStatement = NonNullable<Awaited<ReturnType<typeof memberStatement>>>;

export type AdjustResult = { ok: true } | { ok: false; problem: "adjust" | "duplicate" | "stale" | "overdraft" };

/** A credit opens a lot with its own expiry; a debit takes from the lots that expire first. History is only added to. */
export async function adjustPoints(actorId: string, raw: unknown, now = new Date()): Promise<AdjustResult> {
  const parsed = adjustInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "adjust" };
  const input = parsed.data;
  const config = await getLoyaltyConfig();
  return getDb().$transaction(async (tx) => {
    await assertPermission(actorId, GRANT, tx);
    const membership = await tx.membership.findUnique({ where: { id: input.membershipId }, select: { customerId: true } });
    if (!membership) return { ok: false, problem: "adjust" } as const;
    // The same row checkout locks, so points cannot be spent while they are being taken away.
    await tx.$queryRaw`SELECT id FROM customer WHERE id = ${membership.customerId}::uuid FOR UPDATE`;
    const key = `adjust:${input.requestId}`;
    if (await tx.pointsEntry.findFirst({ where: { eventKey: { startsWith: key } }, select: { id: true } })) return { ok: false, problem: "duplicate" } as const;
    const { lots, balance } = await pointsOf(tx, input.membershipId, now);
    const common = { membershipId: input.membershipId, kind: "ADJUST" as const, reason: input.reason, actorId, createdAt: now };
    if (input.op === "credit") {
      await tx.pointsEntry.create({ data: { ...common, eventKey: key, points: input.points, expiresAt: addMonths(now, config.expiryMonths) } });
    } else {
      if (balance !== input.expectedBalance) return { ok: false, problem: "stale" } as const;
      const uses = allocateRedemption(lots, input.points);
      if (!uses) return { ok: false, problem: "overdraft" } as const;
      for (const use of uses) await tx.pointsEntry.create({ data: { ...common, eventKey: `${key}:${use.lotId}`, points: -use.points, sourceLotId: use.lotId } });
    }
    const after = balance + (input.op === "credit" ? input.points : -input.points);
    await audit(tx, actorId, { action: "points.adjust", target: `membership:${input.membershipId}`, before: { balance }, after: { balance: after, reason: input.reason } });
    return { ok: true } as const;
  });
}

// ───────────── Gift coupons ─────────────

const COUPON_ENTRY: Record<string, string> = { issue: "Issued", spend: "Used", restore: "Returned" };

export async function listGiftCoupons(actorId: string) {
  await assertPermission(actorId, GRANT);
  const rows = await getDb().giftCoupon.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 100,
    include: { entries: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, membership: { select: { id: true, customer: { select: { name: true } } } } },
  });
  return rows.map((c) => {
    let balance = 0;
    const entries = c.entries.map((e) => {
      balance += Number(e.amountPaise);
      return { id: e.id, at: e.createdAt.toISOString(), kind: COUPON_ENTRY[e.eventKey.split(":")[0]] ?? "Entry", amountPaise: Number(e.amountPaise), balancePaise: balance };
    });
    return {
      id: c.id,
      member: c.membership.customer.name,
      code: memberCode(c.membership.id),
      year: c.issueYear,
      valuePaise: Number(c.valuePaise),
      balancePaise: balance,
      expiresOn: c.expiresOn.toISOString().slice(0, 10),
      entries,
    };
  });
}
export type GiftRow = Awaited<ReturnType<typeof listGiftCoupons>>[number];

/** The same timer work that runs every minute, on demand. Repeating it adds nothing. */
export async function runGiftWork(actorId: string) {
  await assertPermission(actorId, GRANT);
  return runLoyaltyWork();
}

// ───────────── Member-only access ─────────────

export async function memberAccess(actorId: string) {
  await assertPermission(actorId, GRANT);
  const db = getDb();
  const [collections, products] = await Promise.all([
    db.collection.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true, memberOnly: true } }),
    db.product.findMany({ where: { status: "PUBLISHED" }, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true, code: true, categoryId: true, memberOnly: true } }),
  ]);
  return { collections, products: products.map((p) => ({ ...p, published: true })) };
}

/** Takes the changes only, so a list loaded earlier cannot undo someone else's. */
export type AccessChange = { restrict: string[]; open: string[] };

export async function saveMemberAccess(actorId: string, input: { collections: AccessChange; products: AccessChange }): Promise<{ ok: true } | { ok: false; problem: "access" }> {
  const valid = (list: unknown): list is string[] => Array.isArray(list) && list.length <= 2000 && list.every((v) => typeof v === "string" && isUuid(v));
  const lists = [input?.collections?.restrict, input?.collections?.open, input?.products?.restrict, input?.products?.open];
  if (!lists.every(valid)) return { ok: false, problem: "access" };
  return getDb().$transaction(async (tx) => {
    await assertPermission(actorId, GRANT, tx);
    await tx.collection.updateMany({ where: { id: { in: input.collections.restrict } }, data: { memberOnly: true } });
    await tx.collection.updateMany({ where: { id: { in: input.collections.open } }, data: { memberOnly: false } });
    await tx.product.updateMany({ where: { id: { in: input.products.restrict } }, data: { memberOnly: true } });
    await tx.product.updateMany({ where: { id: { in: input.products.open } }, data: { memberOnly: false } });
    await audit(tx, actorId, { action: "membership.access", target: "membership", after: { collections: input.collections, products: input.products } });
    return { ok: true } as const;
  });
}
