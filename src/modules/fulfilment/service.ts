import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { creditDelivery, runLoyaltyWork } from "@/modules/loyalty/service";
import { advanceDueReturns } from "@/modules/returns/advance";
import { getPackingWaitMs } from "./settings";
import { nextStep, STEP_MS, type ShippingStatus } from "./rules";

const MILESTONE_LABEL = { PACKED: "packed", SHIPPED: "shipped", DELIVERED: "delivered" } as const;

async function lockOrder(tx: Prisma.TransactionClient, orderId: string) {
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
}

/**
 * Moves one order through every step that is due at `now`. The order row is held,
 * state and time are rechecked, and each step is written once: its event key is
 * unique, so a second timer running at the same moment adds nothing. A late timer
 * catches up and dates each step from when it was due, not from when it ran.
 * Returns how many steps it took.
 */
export async function advanceOrder(orderId: string, now: Date = new Date()): Promise<number> {
  return getDb().$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { status: true, nextDueAt: true, orderNumber: true, customer: { select: { email: true } }, events: { where: { type: "PACKING_STARTED" }, select: { id: true } }, items: { select: { customised: true } } },
    });
    if (!order) return 0;

    let status = order.status as ShippingStatus;
    let packingStarted = order.events.length > 0;
    let due = order.nextDueAt;
    let taken = 0;
    // A step is only taken once its time has come. The loop ends when the next one is in the future.
    while (due && due.getTime() <= now.getTime()) {
      const step = nextStep({ status, packingStarted });
      if (!step) {
        due = null;
        break;
      }
      await tx.orderEvent.createMany({
        data: [
          {
            orderId,
            eventKey: `order:${orderId}:${step.kind}`,
            type: step.kind,
            // Starting the flow of a made-to-order order is the AI Customer Support Agent's job (a fixed rule in code, no model call).
            actorKind: step.kind === "PACKING_STARTED" && order.items.some((i) => i.customised) ? "AI_AGENT" : "SYSTEM",
            occurredAt: due,
          },
        ],
        skipDuplicates: true,
      });
      if (step.kind === "PACKING_STARTED") packingStarted = true;
      status = step.status;
      if (step.kind !== "PACKING_STARTED") {
        const label = MILESTONE_LABEL[step.kind];
        // One message per milestone: the key repeats, the message cannot.
        await tx.mailMessage.createMany({
          data: [
            {
              eventKey: `order-${label}:${orderId}`,
              recipient: order.customer.email,
              template: `order-${label}`,
              subject: `Your HandloomHaat order HH-${String(order.orderNumber).padStart(6, "0")} is ${label}`,
              body: `Your order HH-${String(order.orderNumber).padStart(6, "0")} is ${label}.`,
            },
          ],
          skipDuplicates: true,
        });
      }
      // Points and tier spend are credited when the order arrives, in this same transaction, once per line.
      if (step.kind === "DELIVERED") await creditDelivery(tx, orderId, due);
      due = step.kind === "DELIVERED" ? null : new Date(due.getTime() + STEP_MS);
      taken++;
    }
    if (taken > 0) await tx.order.update({ where: { id: orderId }, data: { status, nextDueAt: due } });
    return taken;
  });
}

/**
 * The one-minute timer's work: every order whose next step is due, oldest first.
 * A failed order is skipped for this run and stays due for the next, so one bad
 * record never stops the others.
 */
export async function advanceDueWork(now: Date = new Date()): Promise<{ orders: number; steps: number; failed: number }> {
  const due = await getDb().order.findMany({
    where: { nextDueAt: { lte: now }, status: { in: ["PLACED", "PACKED", "SHIPPED"] } },
    orderBy: [{ nextDueAt: "asc" }, { id: "asc" }],
    select: { id: true },
    take: 500,
  });
  let steps = 0;
  let failed = 0;
  for (const { id } of due) {
    try {
      steps += await advanceOrder(id, now);
    } catch (error) {
      failed++;
      console.error(`advanceOrder ${id} failed`, error);
    }
  }
  const returns = await advanceDueReturns(now);
  // Gift coupons for members who qualified, points that ran out, and the one reminder before they do.
  const loyalty = await runLoyaltyWork(now).catch((error) => {
    console.error("runLoyaltyWork failed", error);
    return null;
  });
  return { orders: due.length, steps: steps + returns.steps + (loyalty ? loyalty.coupons + loyalty.expired + loyalty.reminders : 0), failed: failed + returns.failed + (loyalty ? 0 : 1) };
}

export type ReadyOutcome = { ok: true; started: boolean } | { ok: false; reason: "not_found" | "cancelled" };

/**
 * The weaver, or the manager for them, marks one made-to-order piece ready. The
 * order is shown as ready whoever pressed it. A repeat does nothing, so the
 * ready time (and so the packing time) cannot be pushed back. When the last
 * piece is ready the packing time is set ten minutes ahead (a setting), which
 * is what the AI Customer Support Agent's automatic start follows.
 */
export async function markJobReady(jobId: string, actor: { kind: "STAFF" | "AI_AGENT"; id: string | null }, now: Date = new Date()): Promise<ReadyOutcome> {
  const wait = await getPackingWaitMs();
  return getDb().$transaction(async (tx): Promise<ReadyOutcome> => {
    const job = await tx.productionJob.findUnique({ where: { id: jobId }, select: { orderItem: { select: { orderId: true } } } });
    if (!job) return { ok: false, reason: "not_found" };
    const orderId = job.orderItem.orderId;
    await lockOrder(tx, orderId);
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true } });
    if (order.status === "CANCELLED") return { ok: false, reason: "cancelled" };

    const flip = await tx.productionJob.updateMany({
      where: { id: jobId, state: "ASSIGNED" },
      data: { state: "READY", readyAt: now, readyByKind: actor.kind, readyById: actor.id },
    });
    if (flip.count === 0) return { ok: true, started: false };
    await tx.orderEvent.create({ data: { orderId, eventKey: `job:${jobId}:ready`, type: "JOB_READY", actorKind: actor.kind, actorId: actor.id, occurredAt: now } });

    const waiting = await tx.productionJob.count({ where: { orderItem: { orderId }, state: "ASSIGNED" } });
    if (waiting > 0) return { ok: true, started: false };
    await tx.orderEvent.create({ data: { orderId, eventKey: `order:${orderId}:ALL_READY`, type: "ALL_READY", actorKind: "AI_AGENT", occurredAt: now } });
    await tx.order.update({ where: { id: orderId }, data: { nextDueAt: new Date(now.getTime() + wait) } });
    return { ok: true, started: true };
  });
}
