import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { PAYMENT_METHODS } from "@/modules/checkout/contracts";
import { invoiceView, orderLabel } from "@/modules/checkout/service";
import { orderNumberFrom } from "@/modules/support/rules";
import { when } from "./format";
import { PAYMENT_STATES, verifyPayment } from "./rules";

// Payment attempts and invoices as supporting records for Finance. Read only:
// verifying a payment and issuing an invoice belong to checkout.

const PAGE_SIZE = 20;
const page = z.coerce.number().int().min(1).max(10_000).catch(1);
const search = z.string().trim().max(80).catch("");

/** Successful payments whose order or invoice is missing or for another amount: verifyPayment's rule, as a query. */
async function mismatchedIds(): Promise<string[]> {
  const rows = await getDb().$queryRaw<{ id: string }[]>`
    SELECT p.id FROM payment_attempt p
    LEFT JOIN orders o ON o.checkout_attempt_id = p.checkout_attempt_id
    LEFT JOIN invoice i ON i.order_id = o.id
    WHERE p.outcome = 'SUCCESS' AND (o.id IS NULL OR i.id IS NULL OR o.total_paise <> p.amount_paise OR i.total_paise <> p.amount_paise)`;
  return rows.map((r) => r.id);
}

const flagAfter = z.object({ after: z.object({ reason: z.string() }) });

/** For each payment attempt: does it agree with its order and invoice, and was anything flagged about it? */
export async function paymentChecks(ids: string[]) {
  const db = getDb();
  const [rows, flags] = await Promise.all([
    db.paymentAttempt.findMany({
      where: { id: { in: ids } },
      select: { id: true, outcome: true, amountPaise: true, checkoutAttempt: { select: { order: { select: { totalPaise: true, invoice: { select: { totalPaise: true } } } } } } },
    }),
    db.auditLog.findMany({ where: { action: "payment.flag", target: { in: ids.map((id) => `payment:${id}`) } }, orderBy: { createdAt: "asc" }, select: { target: true, changes: true } }),
  ]);
  return new Map(
    rows.map((p) => {
      const { order } = p.checkoutAttempt;
      const flag = flagAfter.safeParse(flags.findLast((f) => f.target === `payment:${p.id}`)?.changes);
      const checked = verifyPayment({
        outcome: p.outcome,
        amountPaise: Number(p.amountPaise),
        order: order ? { totalPaise: Number(order.totalPaise), invoiceTotalPaise: order.invoice ? Number(order.invoice.totalPaise) : null } : null,
      });
      return [p.id, { ...checked, flag: flag.success ? flag.data.after.reason : null }];
    }),
  );
}

const paymentFilter = z.object({ search, state: z.enum(["", ...PAYMENT_STATES]).catch(""), method: z.enum(["", ...PAYMENT_METHODS]).catch(""), page });

export async function listPaymentAttempts(actorId: string, raw: unknown) {
  await assertPermission(actorId, "payment.record.view");
  const filter = paymentFilter.parse(raw);
  const where: Prisma.PaymentAttemptWhereInput = {};
  if (filter.state === "FAILED") where.outcome = "FAILURE";
  if (filter.state === "MISMATCH") where.id = { in: await mismatchedIds() };
  if (filter.state === "VERIFIED") {
    where.outcome = "SUCCESS";
    where.id = { notIn: await mismatchedIds() };
  }
  if (filter.method) where.method = filter.method;
  if (filter.search) {
    const has = { contains: filter.search, mode: "insensitive" as const };
    const number = orderNumberFrom(filter.search);
    where.OR = [{ reference: has }, { checkoutAttempt: { customer: { name: has } } }, ...(number === null ? [] : [{ checkoutAttempt: { order: { orderNumber: number } } }])];
  }
  const db = getDb();
  const [total, rows] = await Promise.all([
    db.paymentAttempt.count({ where }),
    db.paymentAttempt.findMany({
      where,
      orderBy: [{ occurredAt: "desc" }, { id: "asc" }],
      skip: (filter.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, reference: true, method: true, amountPaise: true, outcome: true, occurredAt: true,
        checkoutAttempt: { select: { customer: { select: { name: true } }, order: { select: { id: true, orderNumber: true, invoice: { select: { id: true } } } } } },
      },
    }),
  ]);
  const checks = await paymentChecks(rows.map((p) => p.id));
  return {
    filter,
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map((p) => {
      const { order } = p.checkoutAttempt;
      return {
        id: p.id,
        reference: p.reference,
        method: p.method,
        amountPaise: Number(p.amountPaise),
        atLabel: when(p.occurredAt),
        customer: p.checkoutAttempt.customer.name,
        order: order ? orderLabel(order.orderNumber) : null,
        invoiceOrderId: order?.invoice ? order.id : null,
        ...checks.get(p.id)!,
      };
    }),
  };
}

const invoiceFilter = z.object({ search, page });

export async function listInvoices(actorId: string, raw: unknown) {
  await assertPermission(actorId, "invoice.view");
  const filter = invoiceFilter.parse(raw);
  const where: Prisma.InvoiceWhereInput = {};
  if (filter.search) {
    const has = { contains: filter.search, mode: "insensitive" as const };
    const number = orderNumberFrom(filter.search);
    where.OR = [{ invoiceNumber: has }, { order: { customer: { name: has } } }, ...(number === null ? [] : [{ order: { orderNumber: number } }])];
  }
  const db = getDb();
  const [total, rows] = await Promise.all([
    db.invoice.count({ where }),
    db.invoice.findMany({
      where,
      orderBy: [{ issuedAt: "desc" }, { id: "asc" }],
      skip: (filter.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { orderId: true, invoiceNumber: true, taxPaise: true, totalPaise: true, issuedAt: true, order: { select: { orderNumber: true, customer: { select: { name: true } } } } },
    }),
  ]);
  return {
    filter,
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map((i) => ({
      orderId: i.orderId,
      number: i.invoiceNumber,
      order: orderLabel(i.order.orderNumber),
      customer: i.order.customer.name,
      taxPaise: Number(i.taxPaise),
      totalPaise: Number(i.totalPaise),
      issuedLabel: when(i.issuedAt),
    })),
  };
}

/** One invoice exactly as it was issued, by its order. */
export async function getFinanceInvoice(actorId: string, orderId: string) {
  await assertPermission(actorId, "invoice.view");
  if (!z.uuid().safeParse(orderId).success) return null;
  const row = await getDb().invoice.findUnique({ where: { orderId } });
  return row ? invoiceView(row) : null;
}
