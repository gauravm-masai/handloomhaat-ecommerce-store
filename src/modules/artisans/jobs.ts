// Made-to-order work, as the manager sees all of it and an artisan sees their own.
// Jobs are made at checkout; this only reads them and records the maker's response.
// Nothing about who bought a piece is ever read here.
import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { AccessDenied, assertPermission, audit } from "@/modules/access/guard";
import { istDate } from "@/modules/auth/rules";
import { lineConfigSchema, STITCH_KEYS } from "@/modules/cart/config";
import { isShade } from "@/modules/cart/shade";
import { MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";
import { orderLabel } from "@/modules/checkout/service";
import { markJobReady } from "@/modules/fulfilment/service";
import { mediaUrl } from "@/modules/content/media";
import { thumbnailSrcSet } from "@/modules/storefront/picture";
import { isOverdue, JOB_PAGE_SIZE, jobQuerySchema, jobRef, orderNumberIn, responseSchema, type JobQuery } from "./job-rules";

const ALL = "production.update";
const OWN = "production.assigned.update";
const RESPONSE = "production.response";

/** "all" is the manager's queue; "own" is the signed-in artisan's. */
export type JobScope = "all" | "own";

export type Job = {
  id: string;
  ref: string;
  orderRef: string;
  item: string;
  image: { url: string; srcSet?: string } | null;
  quantity: number;
  /** YYYY-MM-DD. */
  due: string;
  state: "ASSIGNED" | "READY";
  overdue: boolean;
  maker: string;
  /** The shade asked for, or the piece's own colour. */
  colour: string;
  customColour: boolean;
  /** Set when the shade is a picked colour rather than a named one. */
  swatch: string | null;
  /** Blouse choices, or null when only the colour is made to order. */
  stitching: [(typeof STITCH_KEYS)[number], string][] | null;
  measurements: { key: string; inches: string }[];
  instructions: string;
  response: { text: string; by: string; at: Date | null } | null;
  ready: { by: string; at: Date } | null;
};
export type JobQueue = {
  /** False for an artisan whose login is linked to no maker. */
  linked: boolean;
  jobs: Job[];
  total: number;
  page: number;
  pages: number;
  query: JobQuery;
  makers: { id: string; name: string }[];
};

type Db = Prisma.TransactionClient;

/** Which jobs this person may touch: every one, or their own maker's. The maker comes from the account, never the browser. */
async function scopeOf(db: Db, actorId: string, scope: JobScope): Promise<{ weaverId: string | null; all: boolean }> {
  if (scope === "all") {
    await assertPermission(actorId, ALL, db);
    return { all: true, weaverId: null };
  }
  await assertPermission(actorId, OWN, db);
  const user = await db.staffUser.findUnique({ where: { id: actorId }, select: { weaverId: true } });
  return { all: false, weaverId: user?.weaverId ?? null };
}

const itemConfig = lineConfigSchema.extend({
  measurements: z.record(z.string(), z.number()).nullable().optional(),
  instructions: z.string().optional(),
});
const itemSnapshot = z.object({ colour: z.string().catch(""), imageKey: z.string().nullable().catch(null) });

// A cancelled order's work is not wanted.
const live = { orderItem: { order: { status: { not: "CANCELLED" as const } } } } satisfies Prisma.ProductionJobWhereInput;

export async function listJobs(actorId: string, scope: JobScope, raw: unknown, now: Date = new Date()): Promise<JobQueue> {
  const db = getDb();
  const { all, weaverId } = await scopeOf(db, actorId, scope);
  const query = jobQuerySchema.parse(raw ?? {});
  if (!all) query.maker = "";
  const none = { jobs: [], total: 0, page: 1, pages: 1, query, makers: [] };
  if (!all && !weaverId) return { ...none, linked: false };

  const today = istDate(now);
  const filters: Prisma.ProductionJobWhereInput[] = [live];
  if (!all) filters.push({ weaverId: weaverId! });
  else if (query.maker) filters.push({ weaverId: query.maker });
  if (query.view === "ready") filters.push({ state: "READY" });
  if (query.view === "open") filters.push({ state: "ASSIGNED" });
  if (query.view === "overdue") filters.push({ state: "ASSIGNED", dueDate: { lt: new Date(today) } });
  if (query.q) {
    const contains = { contains: query.q, mode: "insensitive" } as const;
    const number = orderNumberIn(query.q);
    filters.push({
      OR: [{ orderItem: { productName: contains } }, ...(all ? [{ weaver: { is: { name: contains } } }] : []), ...(number ? [{ orderItem: { order: { orderNumber: number } } }] : [])],
    });
  }
  const where: Prisma.ProductionJobWhereInput = { AND: filters };

  const total = await db.productionJob.count({ where });
  const pages = Math.max(1, Math.ceil(total / JOB_PAGE_SIZE));
  const page = Math.min(query.page, pages);
  const found = await db.productionJob.findMany({
    where,
    // Unfinished work first, the earliest promise at the top.
    orderBy: [{ state: "asc" }, { dueDate: "asc" }, { id: "asc" }],
    skip: (page - 1) * JOB_PAGE_SIZE,
    take: JOB_PAGE_SIZE,
    select: {
      id: true,
      state: true,
      dueDate: true,
      makerResponse: true,
      readyAt: true,
      readyById: true,
      weaver: { select: { name: true } },
      orderItem: { select: { lineNumber: true, productName: true, quantity: true, configSnapshot: true, productSnapshot: true, order: { select: { orderNumber: true } } } },
    },
  });

  const answered = found.filter((j) => j.makerResponse).map((j) => `production_job:${j.id}`);
  const log = answered.length
    ? await db.auditLog.findMany({ where: { action: RESPONSE, target: { in: answered } }, orderBy: { createdAt: "desc" }, select: { target: true, actorId: true, createdAt: true } })
    : [];
  const actorIds = [...log.map((l) => l.actorId), ...found.map((j) => j.readyById)].flatMap((id) => (id ? [id] : []));
  const people = await db.staffUser.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
  const names = new Map(people.map((p) => [p.id, p.name]));

  const jobs = found.map((j): Job => {
    const line = j.orderItem;
    const config = itemConfig.safeParse(line.configSnapshot);
    const snapshot = itemSnapshot.safeParse(line.productSnapshot);
    const stitching = config.success ? config.data.stitching : null;
    const shade = config.success ? config.data.customColour : null;
    const measured = config.success ? config.data.measurements : null;
    const imageKey = snapshot.success ? snapshot.data.imageKey : null;
    const due = j.dueDate.toISOString().slice(0, 10);
    const last = log.find((l) => l.target === `production_job:${j.id}`);
    return {
      id: j.id,
      ref: jobRef(line.order.orderNumber, line.lineNumber),
      orderRef: orderLabel(line.order.orderNumber),
      item: line.productName,
      image: imageKey ? { url: mediaUrl(imageKey), srcSet: thumbnailSrcSet(imageKey) } : null,
      quantity: line.quantity,
      due,
      state: j.state,
      overdue: isOverdue(j.state, due, today),
      maker: j.weaver.name,
      colour: shade ?? (snapshot.success ? snapshot.data.colour : ""),
      customColour: Boolean(shade),
      swatch: shade && isShade(shade) ? shade : null,
      stitching: stitching ? STITCH_KEYS.flatMap((k) => (stitching[k] ? [[k, stitching[k]] as [typeof k, string]] : [])) : null,
      measurements: measured ? MEASUREMENT_FIELDS.filter((f) => f.key in measured).map((f) => ({ key: f.key, inches: String(measured[f.key] / 4) })) : [],
      instructions: (config.success && config.data.instructions) || "",
      response: j.makerResponse ? { text: j.makerResponse, by: (last?.actorId && names.get(last.actorId)) || "", at: last?.createdAt ?? null } : null,
      ready: j.readyAt ? { by: (j.readyById && names.get(j.readyById)) || "", at: j.readyAt } : null,
    };
  });

  const makers = all ? await db.weaver.findMany({ where: { productionJobs: { some: live } }, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true } }) : [];
  return { linked: true, jobs, total, page, pages, query: { ...query, page }, makers };
}

export type RespondResult = { ok: true } | { ok: false; problem: "missing" | "invalid" | "finished" | "conflict" };

/**
 * Record the maker's response on an unfinished job. `previous` is what the writer
 * saw, so two people cannot overwrite each other unawares. Who wrote it and when
 * is kept in the audit log, in the same transaction.
 */
export async function saveJobResponse(actorId: string, scope: JobScope, jobId: string, text: string, previous: string): Promise<RespondResult> {
  if (!z.uuid().safeParse(jobId).success) return { ok: false, problem: "missing" };
  return getDb().$transaction(
    async (tx): Promise<RespondResult> => {
      const { all, weaverId } = await scopeOf(tx, actorId, scope);
      await tx.$queryRaw`SELECT id FROM production_job WHERE id = ${jobId}::uuid FOR UPDATE`;
      const job = await tx.productionJob.findUnique({ where: { id: jobId }, select: { weaverId: true, state: true, makerResponse: true, orderItem: { select: { order: { select: { status: true } } } } } });
      // Someone else's job is refused the same way whether or not it exists.
      if (!all && job?.weaverId !== weaverId) throw new AccessDenied();
      if (!job) return { ok: false, problem: "missing" };
      const parsed = responseSchema.safeParse(text);
      if (!parsed.success) return { ok: false, problem: "invalid" };
      if (job.state !== "ASSIGNED" || job.orderItem.order.status === "CANCELLED") return { ok: false, problem: "finished" };
      // Sent twice: already saved.
      if (job.makerResponse === parsed.data) return { ok: true };
      if ((job.makerResponse ?? "") !== previous) return { ok: false, problem: "conflict" };
      await tx.productionJob.update({ where: { id: jobId }, data: { makerResponse: parsed.data } });
      await audit(tx, actorId, { action: RESPONSE, target: `production_job:${jobId}`, before: { response: job.makerResponse }, after: { response: parsed.data } });
      return { ok: true };
    },
    { timeout: 30_000 },
  );
}

export type ReadyResult =
  /** `waiting` pieces on the order are still being made. Once none are, `startsAt` is when packing starts. */
  { ok: true; waiting: number; startsAt: Date | null } | { ok: false; problem: "missing" | "finished" };

/**
 * The maker, or the manager for them, says one job is finished. Who did it is
 * saved on the job and the order's history. A repeat changes nothing.
 */
export async function markReady(actorId: string, scope: JobScope, jobId: string, now: Date = new Date()): Promise<ReadyResult> {
  if (!z.uuid().safeParse(jobId).success) return { ok: false, problem: "missing" };
  const db = getDb();
  const { all, weaverId } = await scopeOf(db, actorId, scope);
  // A job never changes maker, so this cannot go stale before the write.
  const job = await db.productionJob.findUnique({ where: { id: jobId }, select: { weaverId: true, orderItem: { select: { orderId: true } } } });
  if (!all && job?.weaverId !== weaverId) throw new AccessDenied();
  if (!job) return { ok: false, problem: "missing" };
  const outcome = await markJobReady(jobId, { kind: "STAFF", id: actorId }, now);
  if (!outcome.ok) return { ok: false, problem: outcome.reason === "cancelled" ? "finished" : "missing" };
  const { orderId } = job.orderItem;
  const waiting = await db.productionJob.count({ where: { orderItem: { orderId }, state: "ASSIGNED" } });
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, select: { nextDueAt: true } });
  return { ok: true, waiting, startsAt: waiting ? null : order.nextDueAt };
}
