import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { collectedPaise } from "@/modules/returns/rules";
import { agentId } from "./invoice";
import { refundShares, type Unit } from "./shares";

// What the AI Finance Agent does with a refund request (PRD-07 J05): check the
// evidence, work out the amounts and leave it for the Human Finance Manager. It
// never approves, declines or pays. No AI model is called.

const unit = z.object({ basePaise: z.number(), stitchingPaise: z.number(), colourPaise: z.number(), discountPaise: z.number(), pointsPaise: z.number(), couponPaise: z.number() });

/** The line's per-unit amounts, or none if they cannot be read. */
export function unitsOf(saved: unknown): Unit[] {
  const parsed = z.array(unit).safeParse(saved);
  return parsed.success ? parsed.data : [];
}

/**
 * What each line of a request would refund if checked now, or why it does not add
 * up. Used to prepare a request and again when it is approved. The caller holds
 * the order's row.
 */
export async function checkRefund(tx: Prisma.TransactionClient, refundId: string) {
  const refund = await tx.refundRequest.findUnique({
    where: { id: refundId },
    include: {
      returnRequest: { select: { remedy: true, status: true, unitOrdinals: true } },
      lines: {
        include: {
          orderItem: {
            select: {
              quantity: true, cancelledQuantity: true, paidPaise: true, exchangeCreditPaise: true, unitAllocations: true,
              exchangeLinks: { select: { unitOrdinals: true } },
              refundLines: { select: { unitOrdinals: true, moneyPaise: true, refundRequest: { select: { id: true, status: true, createdAt: true } } } },
            },
          },
        },
      },
    },
  });
  if (!refund) return null;

  // Money already moving or moved always counts; of two requests still waiting, the earlier one holds the units.
  const holds = (other: { id: string; status: string; createdAt: Date }) =>
    other.id !== refund.id &&
    (other.status === "PROCESSING" ||
      other.status === "COMPLETED" ||
      (other.status !== "DECLINED" && (other.createdAt < refund.createdAt || (other.createdAt.getTime() === refund.createdAt.getTime() && other.id < refund.id))));

  const ret = refund.returnRequest;
  const received = ret && ret.remedy === "REFUND" && (ret.status === "RECEIVED" || ret.status === "ACCEPTED" || ret.status === "COMPLETED");

  const results = refund.lines.map((line) => {
    const item = line.orderItem;
    const others = item.refundLines.filter((l) => holds(l.refundRequest));
    return {
      lineId: line.id,
      shares: refundShares({
        units: unitsOf(item.unitAllocations),
        collectedPaise: Number(collectedPaise(item)),
        ordinals: line.unitOrdinals,
        eligible: ret ? (received ? ret.unitOrdinals : []) : Array.from({ length: item.cancelledQuantity }, (_, i) => i + 1),
        claimed: [...others.flatMap((l) => l.unitOrdinals), ...item.exchangeLinks.flatMap((l) => l.unitOrdinals)],
        claimedMoneyPaise: others.reduce((sum, l) => sum + Number(l.moneyPaise), 0),
      }),
    };
  });

  const failed = results.find((r) => !r.shares.ok)?.shares;
  const reason = results.length === 0 ? "The request names no order line" : failed && !failed.ok ? failed.reason : null;
  const lines = results.flatMap(({ lineId, shares }) => (shares.ok ? [{ lineId, ...shares }] : []));
  return { orderId: refund.orderId, status: refund.status, reason, lines, moneyPaise: lines.reduce((sum, l) => sum + l.moneyPaise, 0) };
}

/**
 * Prepares one request that is still "Requested". The caller holds the order's
 * row, so units and amounts cannot move underneath. A request that does not add
 * up stays "Requested", with the reason kept for Finance.
 */
export async function prepareRefund(tx: Prisma.TransactionClient, refundId: string, now: Date = new Date()): Promise<boolean> {
  const checked = await checkRefund(tx, refundId);
  if (!checked || checked.status !== "REQUESTED") return false;
  const { orderId, reason, lines, moneyPaise: total } = checked;
  const target = `refund:${refundId}`;
  if (reason) {
    // Said once: the timer looks again, and may succeed when the evidence arrives.
    const last = await tx.auditLog.findFirst({ where: { action: "refund.prepare.exception", target }, orderBy: { createdAt: "desc" }, select: { changes: true } });
    if (!z.object({ after: z.object({ reason: z.literal(reason) }) }).safeParse(last?.changes).success) {
      await tx.auditLog.create({ data: { actorKind: "AI_AGENT", actorId: await agentId(tx), action: "refund.prepare.exception", target, createdAt: now, changes: { after: { reason } } } });
    }
    return false;
  }

  for (const { lineId, ...shares } of lines) {
    await tx.refundLine.update({
      where: { id: lineId },
      data: { moneyPaise: BigInt(shares.moneyPaise), couponPaise: BigInt(shares.couponPaise), pointsPaise: BigInt(shares.pointsPaise) },
    });
  }
  await tx.refundRequest.update({ where: { id: refundId }, data: { status: "PENDING_REVIEW", amountPaise: BigInt(total), version: { increment: 1 } } });
  const actorId = await agentId(tx);
  await tx.orderEvent.create({
    data: { orderId, eventKey: `refund:${refundId}:prepared`, type: "REFUND_PREPARED", actorKind: "AI_AGENT", actorId, occurredAt: now, data: { refundRequestId: refundId, amountPaise: total } },
  });
  await tx.auditLog.create({ data: { actorKind: "AI_AGENT", actorId, action: "refund.prepare", target, createdAt: now, changes: { after: { amountPaise: total } } } });
  return true;
}

/** Prepares one request outside its creation, with its order held. */
export async function prepareWaitingRefund(refundId: string, now: Date = new Date()): Promise<boolean> {
  return getDb().$transaction(async (tx) => {
    const found = await tx.refundRequest.findUnique({ where: { id: refundId }, select: { orderId: true } });
    if (!found) return false;
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${found.orderId}::uuid FOR UPDATE`;
    return prepareRefund(tx, refundId, now);
  });
}

/** The timer's share, also run when Finance opens the queue: requests still waiting to be prepared. One failure never stops the rest. */
export async function prepareWaitingRefunds(now: Date = new Date()): Promise<void> {
  const waiting = await getDb().refundRequest.findMany({ where: { status: "REQUESTED" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true }, take: 50 });
  for (const { id } of waiting) {
    try {
      await prepareWaitingRefund(id, now);
    } catch (error) {
      console.error(`prepareRefund ${id} failed`, error);
    }
  }
}
