import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { DEFAULT_TRY_ON_DAILY_LIMIT } from "@/modules/tryon/rules";

export const DEFAULT_SHARED_DAILY_LIMIT = 20;

const IST_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
/** The India calendar day, as a date with no time of day. The allowance renews at midnight India time. */
export const istDate = (now: Date) => new Date(`${IST_DAY.format(now)}T00:00:00Z`);

export async function getSharedLimit(): Promise<number> {
  const row = await getDb().setting.findUnique({ where: { key: "ai.sharedDailyLimit" }, select: { value: true } });
  const parsed = z.number().int().min(0).max(1000).safeParse(row?.value);
  return parsed.success ? parsed.data : DEFAULT_SHARED_DAILY_LIMIT;
}

export type Reservation = { ok: true; used: number; limit: number } | { ok: false; reason: "LIMIT"; limit: number };

/**
 * Takes one message from the shopper's shared daily allowance (support chat,
 * stylist and image search share 20) before the AI is called. The shopper's row
 * is held while counting, so two requests at once cannot both take the last one.
 * The same request key never takes two. A failed call gives it back.
 */
export async function reserve(customerId: string, requestKey: string, now: Date = new Date()): Promise<Reservation> {
  const limit = await getSharedLimit();
  const day = istDate(now);
  return getDb().$transaction(async (tx): Promise<Reservation> => {
    await tx.$queryRaw`SELECT id FROM customer WHERE id = ${customerId}::uuid FOR UPDATE`;
    const used = await tx.aiUsage.count({ where: { customerId, bucket: "SHARED", istDate: day, status: { in: ["RESERVED", "SETTLED"] } } });
    const same = await tx.aiUsage.findUnique({ where: { customerId_requestKey: { customerId, requestKey } } });
    if (same && same.status !== "RELEASED") return { ok: true, used, limit };
    if (used >= limit) return { ok: false, reason: "LIMIT", limit };
    // A retry after a failure takes the message again: the failed try was given back.
    if (same) await tx.aiUsage.update({ where: { id: same.id }, data: { status: "RESERVED", istDate: day } });
    else await tx.aiUsage.create({ data: { customerId, requestKey, bucket: "SHARED", istDate: day } });
    return { ok: true, used: used + 1, limit };
  });
}

export const settle = (customerId: string, requestKey: string) =>
  getDb().aiUsage.updateMany({ where: { customerId, requestKey, status: "RESERVED" }, data: { status: "SETTLED" } });

export const release = (customerId: string, requestKey: string) =>
  getDb().aiUsage.updateMany({ where: { customerId, requestKey, status: "RESERVED" }, data: { status: "RELEASED" } });

/** Messages left today, for display. */
export async function remainingToday(customerId: string, now: Date = new Date()): Promise<{ left: number; limit: number }> {
  const [limit, used] = await Promise.all([
    getSharedLimit(),
    getDb().aiUsage.count({ where: { customerId, bucket: "SHARED", istDate: istDate(now), status: { in: ["RESERVED", "SETTLED"] } } }),
  ]);
  return { left: Math.max(0, limit - used), limit };
}

// Virtual try-on has its own allowance, apart from the shared 20 (PRD-09 GOV-02).

/** A reservation older than this belongs to a request that died, so it no longer counts. */
const STALE_MS = 5 * 60_000;

export async function getTryOnLimit(): Promise<number> {
  const row = await getDb().setting.findUnique({ where: { key: "ai.tryOnDailyLimit" }, select: { value: true } });
  const parsed = z.number().int().min(0).max(100).safeParse(row?.value);
  return parsed.success ? parsed.data : DEFAULT_TRY_ON_DAILY_LIMIT;
}

const tryOnUsed = (customerId: string, now: Date): Prisma.AiUsageWhereInput => ({
  customerId,
  bucket: "TRY_ON",
  istDate: istDate(now),
  OR: [{ status: "SETTLED" }, { status: "RESERVED", createdAt: { gt: new Date(now.getTime() - STALE_MS) } }],
});

/**
 * Takes one preview before the AI is called, with the shopper's row held so two
 * tabs cannot both take the last one. A preview is never stored, so a repeated
 * request key cannot be answered again and is refused unless the first try failed.
 */
export async function reserveTryOn(customerId: string, requestKey: string, now: Date = new Date()): Promise<"ok" | "limit" | "duplicate"> {
  const limit = await getTryOnLimit();
  return getDb().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM customer WHERE id = ${customerId}::uuid FOR UPDATE`;
    const same = await tx.aiUsage.findUnique({ where: { customerId_requestKey: { customerId, requestKey } } });
    if (same && same.status !== "RELEASED") return "duplicate";
    if ((await tx.aiUsage.count({ where: tryOnUsed(customerId, now) })) >= limit) return "limit";
    const data = { bucket: "TRY_ON" as const, status: "RESERVED" as const, istDate: istDate(now), createdAt: now };
    if (same) await tx.aiUsage.update({ where: { id: same.id }, data });
    else await tx.aiUsage.create({ data: { customerId, requestKey, ...data } });
    return "ok";
  });
}

export async function tryOnRemaining(customerId: string, now: Date = new Date()): Promise<{ left: number; limit: number }> {
  const [limit, used] = await Promise.all([getTryOnLimit(), getDb().aiUsage.count({ where: tryOnUsed(customerId, now) })]);
  return { left: Math.max(0, limit - used), limit };
}
