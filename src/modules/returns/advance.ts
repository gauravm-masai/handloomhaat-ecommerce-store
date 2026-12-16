import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { lineConfigSchema, stitchingSummary } from "@/modules/cart/config";
import { addressSchema } from "@/modules/checkout/contracts";
import { issueInvoice } from "@/modules/finance/invoice";
import { prepareRefund } from "@/modules/finance/prepare";
import { orderLabel } from "@/modules/checkout/service";
import { getPackingWaitMs, getShippingStepMs } from "@/modules/fulfilment/settings";
import { STEP_MS } from "@/modules/fulfilment/rules";
import { getPolicy } from "@/modules/pricing/policy";
import { promisedDate } from "@/modules/pricing/quote";
import { collectedPaise, requestCode } from "./rules";

const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const MAIL = {
  PICKED_UP: ["picked up", "We have picked up your item."],
  RECEIVED: ["received", "We have received your item."],
} as const;

/**
 * Moves one return through every step due at `now`: pickup, receipt, and then the
 * remedy it asked for. The original order row is held (the same lock a cancel
 * or another return takes), state and time are rechecked, and every step is
 * written once through unique event keys, so two timers add nothing twice.
 * Receipt of a clear claim is accepted by the AI Customer Support Agent; a
 * refund is then only requested (Finance decides), and an exchange places the
 * replacement order. Returns how many steps it took.
 */
export async function advanceReturn(returnId: string, now: Date = new Date()): Promise<number> {
  const [policy, wait, step] = await Promise.all([getPolicy(), getPackingWaitMs(), getShippingStepMs()]);
  return getDb().$transaction(async (tx) => {
    const found = await tx.returnRequest.findUnique({ where: { id: returnId }, select: { orderItem: { select: { orderId: true } } } });
    if (!found) return 0;
    const orderId = found.orderItem.orderId;
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    const ret = await tx.returnRequest.findUniqueOrThrow({
      where: { id: returnId },
      include: { orderItem: { include: { order: { include: { customer: { select: { email: true } } } } } } },
    });

    let status = ret.status;
    let due = ret.nextDueAt;
    let taken = 0;
    let refundId: string | null = null;
    const code = requestCode(ret.id);
    const mail = (key: string, subject: string, body: string) =>
      tx.mailMessage.createMany({ data: [{ eventKey: `${key}:${ret.id}`, recipient: ret.orderItem.order.customer.email, template: key, subject, body }], skipDuplicates: true });
    const event = (type: string, at: Date, actor: "SYSTEM" | "AI_AGENT") =>
      tx.orderEvent.createMany({ data: [{ orderId, eventKey: `return:${ret.id}:${type}`, type, actorKind: actor, occurredAt: at, data: { returnRequestId: ret.id } }], skipDuplicates: true });

    while (due && due.getTime() <= now.getTime() && (status === "REQUESTED" || status === "PICKED_UP")) {
      if (status === "REQUESTED") {
        status = "PICKED_UP";
        await event("RETURN_PICKED_UP", due, "SYSTEM");
        await mail("return-picked-up", `Return ${code} picked up`, MAIL.PICKED_UP[1]);
        due = new Date(due.getTime() + STEP_MS);
      } else {
        await event("RETURN_RECEIVED", due, "SYSTEM");
        await mail("return-received", `Return ${code} received`, MAIL.RECEIVED[1]);
        await event("RETURN_ACCEPTED", due, "AI_AGENT");
        const item = ret.orderItem;
        const collected = collectedPaise(item);
        if (ret.remedy === "REFUND") {
          // Finance, not this code, decides and pays. The request covers the money paid for the line.
          const refund = await tx.refundRequest.upsert({
            where: { businessKey: `return:${ret.id}` },
            update: {},
            create: {
              orderId,
              returnRequestId: ret.id,
              businessKey: `return:${ret.id}`,
              amountPaise: collected,
              reason: `Return ${code}: ${ret.reason}`,
              lines: { create: { orderItemId: item.id, unitOrdinals: ret.unitOrdinals, moneyPaise: collected } },
            },
            select: { id: true },
          });
          await mail("return-refund-requested", `Refund requested for return ${code}`, `A refund of ${Number(collected) / 100} rupees has been requested and is waiting for Finance. Request ${refund.id}.`);
          refundId = refund.id;
          status = "ACCEPTED";
        } else {
          const replacement = await placeReplacement(tx, ret, due, policy, wait, step);
          await mail("return-replacement", `Replacement ordered for return ${code}`, `Your replacement order ${orderLabel(replacement.orderNumber)} is placed. No additional payment is needed.`);
          status = "COMPLETED";
        }
        due = null;
      }
      taken++;
    }
    if (taken > 0) await tx.returnRequest.update({ where: { id: returnId }, data: { status, nextDueAt: due } });
    // After the status is saved: only a received return is evidence for a refund.
    if (refundId) await prepareRefund(tx, refundId, now);
    return taken;
  });
}

type ReturnWithOrder = Prisma.ReturnRequestGetPayload<{ include: { orderItem: { include: { order: true } } } }>;

/**
 * The replacement for an exchange: the same product and choices, a new order of
 * its own through its own checkout attempt, linked to the original line. The
 * original payment is its credit, so nothing is charged. It is then fulfilled
 * like any new order: a made-to-order line waits for the weaver, a ready one is
 * packed after the wait. The link's unique key means a repeat reuses it.
 */
async function placeReplacement(tx: Prisma.TransactionClient, ret: ReturnWithOrder, at: Date, policy: Awaited<ReturnType<typeof getPolicy>>, waitMs: number, stepMs: number) {
  const existing = await tx.exchangeLink.findUnique({ where: { requestKey: `exchange:${ret.id}` }, select: { replacementOrder: { select: { orderNumber: true } } } });
  if (existing?.replacementOrder) return existing.replacementOrder;

  const item = ret.orderItem;
  const original = item.order;
  const config = lineConfigSchema.safeParse(item.configSnapshot);
  const days = policy.baseDays + (config.success && config.data.stitching ? policy.stitchingDays : 0) + (config.success && config.data.customColour ? policy.customColourDays : 0);
  const promised = promisedDate(at, days);
  const attempt = await tx.checkoutAttempt.create({
    data: { customerId: original.customerId, purpose: "EXCHANGE", status: "CONFIRMED", cartVersion: 0n, quoteHash: `exchange:${ret.id}`, quoteJson: json({ returnRequestId: ret.id }) },
    select: { id: true },
  });
  const order = await tx.order.create({
    data: {
      customerId: original.customerId,
      checkoutAttemptId: attempt.id,
      confirmedAt: at,
      addressSnapshot: json(original.addressSnapshot),
      // A new order: the price terms of the original, today's timing.
      policySnapshot: json({ ...(original.policySnapshot as object), packingWaitMs: waitMs, shippingStepMs: stepMs }),
      promisedDate: new Date(promised.iso),
      nextDueAt: item.customised ? null : new Date(at.getTime() + waitMs),
      totalPaise: collectedPaise(item),
      items: {
        create: {
          lineNumber: 1,
          productId: item.productId,
          sourceVariantId: item.sourceVariantId,
          weaverId: item.weaverId,
          productName: item.productName,
          weaverName: item.weaverName,
          weave: item.weave,
          state: item.state,
          fabric: item.fabric,
          productSnapshot: json(item.productSnapshot),
          configSnapshot: json(item.configSnapshot),
          customised: item.customised,
          quantity: item.quantity,
          unitPricePaise: item.unitPricePaise,
          stitchingPaise: item.stitchingPaise,
          colourPaise: item.colourPaise,
          taxPaise: item.taxPaise,
          paidPaise: 0n,
          exchangeCreditPaise: collectedPaise(item),
          unitAllocations: json(item.unitAllocations),
          ...(item.customised ? { productionJob: { create: { weaverId: item.weaverId, dueDate: new Date(promised.iso) } } } : {}),
        },
      },
    },
    select: { id: true, orderNumber: true },
  });
  await tx.exchangeLink.create({
    data: { originalOrderItemId: item.id, returnRequestId: ret.id, checkoutAttemptId: attempt.id, replacementOrderId: order.id, requestKey: `exchange:${ret.id}`, unitOrdinals: ret.unitOrdinals, creditPaise: collectedPaise(item) },
  });
  await tx.orderEvent.create({ data: { orderId: order.id, eventKey: `order:${order.id}:placed`, type: "PLACED", actorKind: "AI_AGENT", occurredAt: at, data: { exchangeFor: ret.id } } });
  await invoiceReplacement(tx, order, original, item, at);
  return order;
}

const exchangeAddresses = z.object({ delivery: addressSchema, billing: addressSchema.nullable() });

/** A replacement has nothing to pay, so its invoice is for ₹0 and shows the exchange credit that covers it. */
async function invoiceReplacement(
  tx: Prisma.TransactionClient,
  order: { id: string; orderNumber: number },
  original: ReturnWithOrder["orderItem"]["order"],
  item: ReturnWithOrder["orderItem"],
  at: Date,
): Promise<void> {
  const addresses = exchangeAddresses.parse(original.addressSnapshot);
  const { gstBps } = z.object({ gstBps: z.number() }).parse(original.policySnapshot);
  const config = lineConfigSchema.safeParse(item.configSnapshot);
  const product = z.object({ colour: z.string(), size: z.string() }).safeParse(item.productSnapshot);
  const gross = Number(item.unitPricePaise) * item.quantity + Number(item.stitchingPaise + item.colourPaise);
  const discount = Number(item.discountPaise);
  const none = { pointsPaise: 0, couponPaise: 0 };

  await issueInvoice(tx, {
    orderId: order.id,
    orderNumber: order.orderNumber,
    at,
    taxPaise: Number(item.taxPaise),
    totalPaise: 0,
    snapshot: json({
      orderNumber: orderLabel(order.orderNumber),
      billTo: addresses.billing ?? addresses.delivery,
      shipTo: addresses.delivery,
      gstBps,
      payment: null,
      totals: { grossPaise: gross, discountPaise: discount, offerName: null, offerCode: null, ...none, pointsUsed: 0, exchangeCreditPaise: gross - discount, taxBasePaise: gross - discount, payablePaise: 0 },
      lines: [
        {
          name: item.productName,
          weaverName: item.weaverName,
          colour: product.success ? product.data.colour : "",
          size: product.success ? product.data.size : "",
          stitching: config.success ? stitchingSummary(config.data.stitching) : "",
          customColour: config.success ? config.data.customColour : null,
          quantity: item.quantity,
          unitBasePaise: Number(item.unitPricePaise),
          stitchingPaise: Number(item.stitchingPaise),
          colourPaise: Number(item.colourPaise),
          totalPaise: gross,
          discountPaise: discount,
          ...none,
          paidPaise: 0,
          taxPaise: Number(item.taxPaise),
        },
      ],
    }),
  });
}

/** The shopper's returns that are due now. Used when they open their pages, so the page is never behind. */
export async function advanceReturnsFor(customerId: string, now: Date = new Date()): Promise<void> {
  const due = await getDb().returnRequest.findMany({ where: { nextDueAt: { lte: now }, orderItem: { order: { customerId } } }, select: { id: true }, orderBy: { nextDueAt: "asc" } });
  for (const { id } of due) await advanceReturn(id, now);
}

/** The timer's share: every return whose next step is due, oldest first. One failure never stops the rest. */
export async function advanceDueReturns(now: Date = new Date()): Promise<{ returns: number; steps: number; failed: number }> {
  const due = await getDb().returnRequest.findMany({ where: { nextDueAt: { lte: now } }, orderBy: [{ nextDueAt: "asc" }, { id: "asc" }], select: { id: true }, take: 500 });
  let steps = 0;
  let failed = 0;
  for (const { id } of due) {
    try {
      steps += await advanceReturn(id, now);
    } catch (error) {
      failed++;
      console.error(`advanceReturn ${id} failed`, error);
    }
  }
  return { returns: due.length, steps, failed };
}
