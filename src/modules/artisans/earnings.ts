// An artisan's own illustrative earnings. Read only: nothing here pays anyone, and no
// amount is worked out from a price. The maker comes from the signed-in account, so
// no id from the browser can show another maker's figures.
import "server-only";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { orderLabel } from "@/modules/checkout/service";
import { jobRef } from "./job-rules";

export const EARNINGS_PERMISSION = "artisan.earnings.own.view";
export const EARNINGS_PAGE_SIZE = 8;

export type Earning = {
  id: string;
  /** Null for an entry that belongs to no job. */
  job: { ref: string; orderRef: string; item: string; quantity: number; madeToOrder: boolean } | null;
  amountPaise: number;
  /** YYYY-MM-DD. */
  entered: string;
  paidAt: Date | null;
};
export type Earnings = {
  /** False when the login is linked to no maker. */
  linked: boolean;
  completedJobs: number;
  /** Entries on made-to-order pieces, which have jobs, and on ready-made pieces, which do not. */
  madeToOrderEntries: number;
  readyMadeEntries: number;
  totalPaise: number;
  paidPaise: number;
  pendingPaise: number;
  entries: Earning[];
  total: number;
  page: number;
  pages: number;
};

export async function getMyEarnings(actorId: string, requestedPage: unknown = 1): Promise<Earnings> {
  await assertPermission(actorId, EARNINGS_PERMISSION);
  const db = getDb();
  const user = await db.staffUser.findUnique({ where: { id: actorId }, select: { weaverId: true } });
  const none = { linked: false, completedJobs: 0, madeToOrderEntries: 0, readyMadeEntries: 0, totalPaise: 0, paidPaise: 0, pendingPaise: 0, entries: [], total: 0, page: 1, pages: 1 };
  if (!user?.weaverId) return none;
  const where = { weaverId: user.weaverId };

  // The totals cover every entry, not only the page shown.
  const [all, paid, completedJobs, madeToOrderEntries] = await Promise.all([
    db.earningEntry.aggregate({ where, _sum: { amountPaise: true }, _count: true }),
    db.earningEntry.aggregate({ where: { ...where, paidAt: { not: null } }, _sum: { amountPaise: true } }),
    db.productionJob.count({ where: { ...where, state: "READY" } }),
    db.earningEntry.count({ where: { ...where, orderItem: { productionJob: { isNot: null } } } }),
  ]);
  const totalPaise = Number(all._sum.amountPaise ?? 0n);
  const paidPaise = Number(paid._sum.amountPaise ?? 0n);
  const pages = Math.max(1, Math.ceil(all._count / EARNINGS_PAGE_SIZE));
  const wanted = Number(requestedPage);
  const page = Number.isInteger(wanted) && wanted > 0 ? Math.min(wanted, pages) : 1;
  const rows = await db.earningEntry.findMany({
    where,
    orderBy: [{ entryDate: "desc" }, { id: "asc" }],
    skip: (page - 1) * EARNINGS_PAGE_SIZE,
    take: EARNINGS_PAGE_SIZE,
    select: {
      id: true,
      amountPaise: true,
      entryDate: true,
      paidAt: true,
      orderItem: { select: { lineNumber: true, productName: true, quantity: true, productionJob: { select: { id: true } }, order: { select: { orderNumber: true } } } },
    },
  });
  return {
    linked: true,
    completedJobs,
    madeToOrderEntries,
    readyMadeEntries: all._count - madeToOrderEntries,
    totalPaise,
    paidPaise,
    pendingPaise: totalPaise - paidPaise,
    entries: rows.map((e) => ({
      id: e.id,
      job: e.orderItem
        ? { ref: jobRef(e.orderItem.order.orderNumber, e.orderItem.lineNumber), orderRef: orderLabel(e.orderItem.order.orderNumber), item: e.orderItem.productName, quantity: e.orderItem.quantity, madeToOrder: e.orderItem.productionJob !== null }
        : null,
      amountPaise: Number(e.amountPaise),
      entered: e.entryDate.toISOString().slice(0, 10),
      paidAt: e.paidAt,
    })),
    total: all._count,
    page,
    pages,
  };
}
