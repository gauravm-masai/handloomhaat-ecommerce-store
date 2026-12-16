import "server-only";
import type { Prisma } from "@/generated/prisma/client";

// What the AI Finance Agent does when an order is confirmed (PRD-07 J01, J02).
// Both run inside the confirming transaction, so an order never exists without
// them, and their unique keys mean a repeat adds nothing.

const AGENT_EMAIL = "ai.finance@handloomhaat.invalid";

/** The agent's identity. Its absence (an unfinished setup) must not stop a shopper's order, so it may be null. */
export async function agentId(tx: Prisma.TransactionClient): Promise<string | null> {
  const agent = await tx.staffUser.findUnique({ where: { email: AGENT_EMAIL }, select: { id: true } });
  return agent?.id ?? null;
}

const invoiceNumber = (issuedAt: Date, orderNumber: number) =>
  `INV-${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(issuedAt)}-${String(orderNumber).padStart(6, "0")}`;

/** The successful payment has been matched to the checkout and to the amount owed. */
export async function recordVerification(tx: Prisma.TransactionClient, paid: { orderId: string; reference: string; amountPaise: number; at: Date }): Promise<void> {
  await tx.orderEvent.create({
    data: {
      orderId: paid.orderId,
      eventKey: `order:${paid.orderId}:payment-verified`,
      type: "PAYMENT_VERIFIED",
      actorKind: "AI_AGENT",
      actorId: await agentId(tx),
      occurredAt: paid.at,
      data: { reference: paid.reference, amountPaise: paid.amountPaise },
    },
  });
}

type NewInvoice = { orderId: string; orderNumber: number; at: Date; taxPaise: number; totalPaise: number; snapshot: Prisma.InputJsonValue };

/** One uniquely numbered invoice for a confirmed order, written once and never changed. Returns its number. */
export async function issueInvoice(tx: Prisma.TransactionClient, invoice: NewInvoice): Promise<string> {
  const number = invoiceNumber(invoice.at, invoice.orderNumber);
  await tx.invoice.create({
    data: {
      orderId: invoice.orderId,
      invoiceNumber: number,
      taxPaise: BigInt(invoice.taxPaise),
      totalPaise: BigInt(invoice.totalPaise),
      issuedAt: invoice.at,
      snapshot: invoice.snapshot,
    },
  });
  await tx.orderEvent.create({
    data: {
      orderId: invoice.orderId,
      eventKey: `order:${invoice.orderId}:invoice-issued`,
      type: "INVOICE_ISSUED",
      actorKind: "AI_AGENT",
      actorId: await agentId(tx),
      occurredAt: invoice.at,
      data: { invoiceNumber: number },
    },
  });
  return number;
}

/** Something about a recorded payment does not add up. Kept for Finance with the reason. */
export async function flagPayment(tx: Prisma.TransactionClient, paymentId: string, reason: string): Promise<void> {
  await tx.auditLog.create({
    data: { actorKind: "AI_AGENT", actorId: await agentId(tx), action: "payment.flag", target: `payment:${paymentId}`, changes: { after: { reason } } },
  });
}
