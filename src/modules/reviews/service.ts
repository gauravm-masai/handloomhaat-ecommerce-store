import { coverFirst } from "@/modules/catalog/cover";
import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { type Generate } from "@/modules/ai/gemini";
import { generateFor } from "@/modules/ai/gateway";
import { productsFor } from "@/modules/catalog/visibility";
import { mediaUrl } from "@/modules/content/media";
import { thumbnailKey, thumbnailSrcSet } from "@/modules/storefront/picture";
import {
  DEFAULT_SUMMARY_MIN,
  PAGE_SIZE,
  SUMMARY_SYSTEM,
  aggregate,
  parseSummary,
  reviewInputSchema,
  shortName,
  summaryPrompt,
  type Histogram,
  type ReviewFilter,
} from "./rules";

/** Whether a product's reviews may be read by this visitor: the product must be visible to them. */
async function visibleProduct(slug: string, isMember: boolean) {
  return getDb().product.findFirst({
    where: { ...productsFor(isMember), slug },
    select: { id: true, name: true, slug: true, weave: true, state: true, images: { orderBy: coverFirst, take: 1, select: { baseKey: true, kinds: true } } },
  });
}

export type ReviewAggregate = { count: number; average: number; histogram: Histogram };

/** One aggregate for the page, the listing card and quick view, from the visible reviews only. */
export async function getAggregate(productId: string, db: Prisma.TransactionClient = getDb()): Promise<ReviewAggregate> {
  const rows = await db.review.groupBy({ by: ["rating"], where: { productId, visible: true }, _count: { _all: true } });
  return aggregate(rows.flatMap((r) => Array<number>(r._count._all).fill(r.rating)));
}

/** Aggregates for many products at once (listing cards): one query, no per-product reads. */
export async function getAggregates(productIds: string[]): Promise<Map<string, { average: number; count: number }>> {
  if (productIds.length === 0) return new Map();
  const rows = await getDb().review.groupBy({ by: ["productId"], where: { productId: { in: productIds }, visible: true }, _avg: { rating: true }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.productId, { average: r._avg.rating ?? 0, count: r._count._all }]));
}

export type ReviewView = {
  id: string;
  author: string;
  rating: number;
  body: string;
  createdAt: Date;
  photos: { id: string; url: string }[];
};

export type ReviewsPage = {
  product: { id: string; name: string; slug: string; weave: string | null; state: string | null; imageUrl: string | null; imageSrcSet?: string };
  aggregate: ReviewAggregate;
  /** Matching the filters. The aggregate above ignores them. */
  total: number;
  reviews: ReviewView[];
  hasMore: boolean;
  summary: { body: string; tags: string[] } | null;
};

/** The photo address goes through our own route, which checks the review is public before it hands out the file. */
export const photoUrl = (photoId: string) => `/api/reviews/photos/${photoId}`;

const orderBy = (sort: ReviewFilter["sort"]): Prisma.ReviewOrderByWithRelationInput[] =>
  sort === "high" ? [{ rating: "desc" }, { createdAt: "desc" }, { id: "desc" }] : sort === "low" ? [{ rating: "asc" }, { createdAt: "desc" }, { id: "desc" }] : [{ createdAt: "desc" }, { id: "desc" }];

/**
 * A product's published reviews for a visitor. The product must be visible to
 * them, so a member-only piece's reviews are not readable by a guest. Star
 * counts and the average always cover every visible review, not just the ones the filters keep.
 */
export async function getReviewsPage(slug: string, filter: ReviewFilter, isMember: boolean): Promise<ReviewsPage | null> {
  const product = await visibleProduct(slug, isMember);
  if (!product) return null;
  const db = getDb();
  const where: Prisma.ReviewWhereInput = {
    productId: product.id,
    visible: true,
    ...(filter.rating ? { rating: filter.rating } : {}),
    ...(filter.photosOnly ? { photos: { some: { hidden: false } } } : {}),
  };
  const [agg, total, rows, summary] = await Promise.all([
    getAggregate(product.id),
    db.review.count({ where }),
    db.review.findMany({
      where,
      orderBy: orderBy(filter.sort),
      // "Show more" asks for the next page and gets everything up to it, so the list only ever grows.
      take: filter.page * PAGE_SIZE,
      select: { id: true, rating: true, body: true, createdAt: true, customer: { select: { name: true, status: true } }, photos: { where: { hidden: false }, orderBy: { id: "asc" }, select: { id: true } } },
    }),
    getSummary(product.id),
  ]);
  const cover = product.images[0];
  const thumb = cover && cover.kinds.includes("THUMBNAIL") ? thumbnailKey(cover) : null;
  return {
    product: { id: product.id, name: product.name, slug: product.slug, weave: product.weave, state: product.state, imageUrl: thumb ? mediaUrl(thumb) : null, imageSrcSet: thumb ? thumbnailSrcSet(thumb) : undefined },
    aggregate: agg,
    total,
    reviews: rows.map((r) => ({
      id: r.id,
      // A closed account's reviews stay, without a name.
      author: r.customer.status === "ACTIVE" ? shortName(r.customer.name) : "",
      rating: r.rating,
      body: r.body,
      createdAt: r.createdAt,
      photos: r.photos.map((p) => ({ id: p.id, url: photoUrl(p.id) })),
    })),
    hasMore: filter.page * PAGE_SIZE < total,
    summary,
  };
}

// ───────────────────────────── Writing ─────────────────────────────

export type Writable =
  | { state: "WRITE"; orderItemId: string; product: { name: string; slug: string }; orderNumber: number }
  | { state: "DONE"; product: { slug: string } }
  | { state: "NOT_DELIVERED" }
  | { state: "NOT_FOUND" };

/** Whether the shopper may review this order line: their own, delivered, not cancelled, not already reviewed. */
export async function getWritable(customerId: string, orderItemId: string): Promise<Writable> {
  if (!z.uuid().safeParse(orderItemId).success) return { state: "NOT_FOUND" };
  const item = await getDb().orderItem.findFirst({
    where: { id: orderItemId, order: { customerId } },
    select: { id: true, quantity: true, cancelledQuantity: true, productName: true, product: { select: { slug: true } }, review: { select: { id: true } }, order: { select: { status: true, orderNumber: true } } },
  });
  if (!item) return { state: "NOT_FOUND" };
  if (item.review) return { state: "DONE", product: { slug: item.product.slug } };
  if (item.order.status !== "DELIVERED" || item.cancelledQuantity >= item.quantity) return { state: "NOT_DELIVERED" };
  return { state: "WRITE", orderItemId: item.id, product: { name: item.productName, slug: item.product.slug }, orderNumber: item.order.orderNumber };
}

export type SubmitOutcome =
  | { kind: "created"; reviewId: string; productId: string; slug: string }
  | { kind: "existing"; slug: string }
  | { kind: "invalid"; errors: Record<string, string> }
  | { kind: "not_allowed"; reason: "NOT_FOUND" | "NOT_DELIVERED" };

/**
 * Saves one review for a delivered line the shopper owns. The line's own ID is
 * unique on the review, so a double click or a retry returns the review that
 * is already there instead of making a second one. Photos have already been
 * stored by the caller; they are linked only if the review is created.
 */
export async function submitReview(customerId: string, raw: unknown, photoKeys: string[]): Promise<SubmitOutcome> {
  const parsed = reviewInputSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { kind: "invalid", errors };
  }
  const input = parsed.data;
  const writable = await getWritable(customerId, input.orderItemId);
  if (writable.state === "NOT_FOUND" || writable.state === "NOT_DELIVERED") return { kind: "not_allowed", reason: writable.state };
  if (writable.state === "DONE") return { kind: "existing", slug: writable.product.slug };

  const db = getDb();
  const item = await db.orderItem.findFirstOrThrow({ where: { id: input.orderItemId, order: { customerId } }, select: { productId: true, product: { select: { slug: true } } } });
  try {
    const review = await db.review.create({
      data: {
        orderItemId: input.orderItemId,
        customerId,
        productId: item.productId,
        rating: input.rating,
        body: input.body,
        photos: { create: photoKeys.map((objectKey) => ({ objectKey })) },
      },
      select: { id: true },
    });
    return { kind: "created", reviewId: review.id, productId: item.productId, slug: item.product.slug };
  } catch (error) {
    // Two submissions at once: the second hits the unique order line and gets the first review back.
    if (typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002") return { kind: "existing", slug: item.product.slug };
    throw error;
  }
}

// ───────────────────────────── The AI summary ──────────────────────

async function summaryMin(): Promise<number> {
  const row = await getDb().setting.findUnique({ where: { key: "reviews.summaryMinCount" }, select: { value: true } });
  const parsed = z.number().int().min(1).max(100).safeParse(row?.value);
  return parsed.success ? parsed.data : DEFAULT_SUMMARY_MIN;
}

/** A fingerprint of the visible reviews. If it changes while a summary is being written, that summary is out of date. */
async function stamp(productId: string): Promise<string> {
  const agg = await getDb().review.aggregate({ where: { productId, visible: true }, _count: { _all: true }, _max: { updatedAt: true } });
  return `${agg._count._all}:${agg._max.updatedAt?.getTime() ?? 0}`;
}

/**
 * The summary to show: the latest one, and only while the product still has
 * enough reviews and no review has changed since it was written. Otherwise
 * nothing is shown and the reviews stand on their own.
 */
export async function getSummary(productId: string): Promise<{ body: string; tags: string[] } | null> {
  const db = getDb();
  const [min, latest, reviews] = await Promise.all([
    summaryMin(),
    db.reviewSummary.findFirst({ where: { productId }, orderBy: { revision: "desc" } }),
    db.review.aggregate({ where: { productId, visible: true }, _count: { _all: true }, _max: { updatedAt: true } }),
  ]);
  if (!latest || reviews._count._all < min) return null;
  if (reviews._max.updatedAt && latest.createdAt.getTime() < reviews._max.updatedAt.getTime()) return null;
  return { body: latest.body, tags: latest.tags };
}

export type RefreshOutcome = "written" | "removed" | "unchanged" | "stale" | "failed";

/**
 * Brings the "Customers say" summary up to date after a review is added or
 * changed. Below the threshold the summary is removed. The model call happens
 * outside any transaction; if the reviews changed meanwhile the result is
 * discarded and the newer change's own refresh wins. A failure leaves the
 * reviews untouched and the summary hidden (never a made-up one).
 * `generate` is injectable so tests use a fixed reply.
 */
export async function refreshSummary(productId: string, generate: Generate = generateFor("review_summary")): Promise<RefreshOutcome> {
  const db = getDb();
  const min = await summaryMin();
  const before = await stamp(productId);
  const count = Number(before.split(":")[0]);
  if (count < min) {
    const removed = await db.reviewSummary.deleteMany({ where: { productId } });
    return removed.count > 0 ? "removed" : "unchanged";
  }
  const rows = await db.review.findMany({ where: { productId, visible: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 30, select: { rating: true, body: true } });
  let draft;
  try {
    draft = parseSummary(await generate({ system: SUMMARY_SYSTEM, turns: [{ role: "user", text: summaryPrompt(rows) }] }));
  } catch {
    return "failed";
  }
  if (!draft) return "failed";
  if ((await stamp(productId)) !== before) return "stale";
  const last = await db.reviewSummary.findFirst({ where: { productId }, orderBy: { revision: "desc" }, select: { revision: true } });
  try {
    await db.reviewSummary.create({ data: { productId, revision: (last?.revision ?? 0) + 1, body: draft.body, tags: draft.tags } });
  } catch {
    return "stale"; // another refresh took this revision first
  }
  return "written";
}

export type ReviewGate =
  | { state: "GUEST" }
  | { state: "WRITE"; orderItemId: string }
  | { state: "DONE" }
  | { state: "NOT_ELIGIBLE" };

/**
 * What the reviews page should offer this visitor for this product: sign in, write
 * a review from a delivered line, read their own (already written), or wait for a
 * verified delivery. Only the shopper's own delivered order lines count.
 */
export async function getReviewGate(customerId: string | null, productId: string): Promise<ReviewGate> {
  if (!customerId) return { state: "GUEST" };
  const items = await getDb().orderItem.findMany({
    where: { productId, order: { customerId, status: "DELIVERED" } },
    orderBy: { order: { confirmedAt: "desc" } },
    select: { id: true, quantity: true, cancelledQuantity: true, review: { select: { id: true } } },
  });
  const delivered = items.filter((i) => i.cancelledQuantity < i.quantity);
  const open = delivered.find((i) => !i.review);
  if (open) return { state: "WRITE", orderItemId: open.id };
  return delivered.length > 0 ? { state: "DONE" } : { state: "NOT_ELIGIBLE" };
}
