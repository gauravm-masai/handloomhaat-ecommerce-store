import "server-only";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { istDate } from "@/modules/marketing/rules";
import { daysIn, type PeriodQuery } from "./period";
import { cancellations, STAGE_EVENTS, STAGES, stageAt } from "./sales-rules";
import { compare, METHODS, readPeriod, windowOf } from "./service";

/** Cancelled lines by the day they were cancelled, at the money that had been booked for them. */
async function readCancellations(window: { gte: Date; lt: Date }) {
  const events = await getDb().orderEvent.findMany({
    where: { type: "ITEM_CANCELLED", occurredAt: window },
    select: {
      orderId: true,
      eventKey: true,
      order: { select: { items: { select: { id: true, paidPaise: true } }, events: { where: { type: "ORDER_CANCELLED", occurredAt: { lt: window.lt } }, select: { id: true } } } },
    },
  });
  return events.map((e) => ({
    orderId: e.orderId,
    paise: Number(e.order.items.find((i) => e.eventKey === `cancel:${i.id}`)?.paidPaise ?? 0n),
    wholeOrder: e.order.events.length > 0,
  }));
}

/** Booked sales and how the period's orders were paid for and fulfilled. Aggregates only; nothing is written. */
export async function getSales(actorId: string, query: PeriodQuery, now: Date = new Date()) {
  await assertPermission(actorId, "report.report.view");
  const { period, facts, orders } = await readPeriod(query, now);
  const window = windowOf(period);
  const db = getDb();
  const [shipping, coupons, cancelled] = await Promise.all([
    db.order.findMany({ where: { confirmedAt: window }, select: { events: { where: { type: { in: STAGE_EVENTS } }, select: { type: true, occurredAt: true } } } }),
    db.orderItem.aggregate({ where: { order: { confirmedAt: window } }, _sum: { couponPaise: true } }),
    readCancellations(window),
  ]);
  const selected = new Set(daysIn(period));
  const current = orders?.filter((o) => selected.has(istDate(o.at))) ?? null;
  const stages = shipping.map((o) => stageAt(o.events, window.lt));
  return {
    period,
    refreshedAt: now,
    ...compare(period, facts),
    methods:
      current &&
      METHODS.map(([method, label]) => {
        const paid = current.filter((o) => o.method === method);
        return { label, orders: paid.length, paise: paid.reduce((sum, o) => sum + o.paise, 0) };
      }).filter((m) => m.orders > 0),
    fulfilment: STAGES.map(([stage, label]) => ({ label, count: stages.filter((s) => s === stage).length })),
    cancelled: cancellations(cancelled),
    couponPaise: Number(coupons._sum.couponPaise ?? 0n),
  };
}
export type Sales = Awaited<ReturnType<typeof getSales>>;
