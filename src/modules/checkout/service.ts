import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { lineConfigSchema, stitchingSummary } from "@/modules/cart/config";
import { mediaUrl } from "@/modules/content/media";
import { thumbnailSrcSet } from "@/modules/storefront/picture";
import { getGstBps, getPolicy } from "@/modules/pricing/policy";
import { promisedDate } from "@/modules/pricing/quote";
import {
  addressSchema,
  giftSchema,
  validateCheckout,
  MEASUREMENT_FIELDS,
  PAYMENT_METHODS,
  type AddressData,
  type Method,
} from "./contracts";
import { getPackingWaitMs } from "@/modules/fulfilment/settings";
import { priceBag, type Pricing } from "./pricing";

const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

/**
 * Take the shopper's row so that two tabs, or a double click, cannot both buy
 * the same bag: the second waits, then finds the order already made.
 */
async function lock(tx: Prisma.TransactionClient, customerId: string) {
  await tx.$queryRaw`SELECT id FROM customer WHERE id = ${customerId}::uuid FOR UPDATE`;
}

// What an attempt remembers of the form. Read back with this schema, never trusted blind.
const storedInput = z.object({
  delivery: addressSchema,
  saveAddress: z.boolean(),
  billing: addressSchema.nullable(),
  gift: giftSchema,
  measurements: z.record(z.string(), z.record(z.string(), z.number())),
});
const storedQuote = z.object({ input: storedInput });

// ───────────────────────────── Review ─────────────────────────────

export type ReviewResult =
  | { ok: true; attemptId: string; totalPaise: number; taxPaise: number; deliveryLabel: string }
  | { ok: false; reason: "empty" | "unavailable" }
  | { ok: false; reason: "invalid"; errors: Record<string, string> };

/**
 * Checks the form against the bag and freezes the price the shopper is about to
 * pay as a checkout attempt. Earlier open attempts are set aside. Nothing is
 * charged and the bag is untouched.
 */
export async function reviewCheckout(customerId: string, raw: unknown): Promise<ReviewResult> {
  const [policy, gstBps] = await Promise.all([getPolicy(), getGstBps()]);
  return getDb().$transaction(async (tx): Promise<ReviewResult> => {
    await lock(tx, customerId);
    const priced = await priceBag(tx, customerId, policy, gstBps);
    if (!priced.ok) return priced;

    const stitched = priced.pricing.lines.filter((l) => l.config.stitching).map((l) => ({ id: l.cartLineId, sleeveless: l.sleeveless }));
    const checked = validateCheckout(raw, stitched);
    if (!checked.ok) return { ok: false, reason: "invalid", errors: checked.errors };
    const { data, quarters } = checked;

    // A saved address is read from the shopper's own records; the browser sends only its ID.
    let delivery: AddressData | null = data.address;
    if (data.addressId) {
      const saved = await tx.address.findFirst({ where: { id: data.addressId, customerId } });
      const parsed = saved ? addressSchema.safeParse({ ...saved, line2: saved.line2 ?? "" }) : null;
      if (!parsed?.success) return { ok: false, reason: "invalid", errors: { address: "required" } };
      delivery = parsed.data;
    }
    if (!delivery) return { ok: false, reason: "invalid", errors: { address: "required" } };

    const customer = await tx.customer.findUniqueOrThrow({ where: { id: customerId }, select: { cartVersion: true } });
    await tx.checkoutAttempt.updateMany({ where: { customerId, status: "OPEN", purpose: "PURCHASE" }, data: { status: "SUPERSEDED" } });
    const attempt = await tx.checkoutAttempt.create({
      data: {
        customerId,
        cartVersion: customer.cartVersion,
        quoteHash: priced.hash,
        quoteJson: json({
          totalPaise: priced.pricing.totalPaise,
          input: { delivery, saveAddress: data.addressId === null && data.saveAddress, billing: data.billing, gift: data.gift, measurements: quarters },
        }),
      },
      select: { id: true },
    });
    return {
      ok: true,
      attemptId: attempt.id,
      totalPaise: priced.pricing.totalPaise,
      taxPaise: priced.pricing.taxPaise,
      deliveryLabel: promisedDate(new Date(), priced.pricing.days).label,
    };
  });
}

// ──────────────────────────── Confirm ─────────────────────────────

export const confirmInput = z.object({
  attemptId: z.uuid(),
  /** One per submission. A retry of the same click reuses it; a deliberate new try uses a new one. */
  reference: z.string().min(8).max(100),
  method: z.enum(PAYMENT_METHODS),
  /** The payment is simulated: the shopper picks the result. No payment details are ever collected. */
  outcome: z.enum(["SUCCESS", "FAILURE"]),
});

export type Confirmation =
  | { kind: "confirmed"; orderId: string; orderNumber: number }
  | { kind: "review"; reason: "QUOTE_CHANGED" | "CART_CHANGED" | "UNAVAILABLE" }
  | { kind: "failed"; reference: string }
  | { kind: "invalid" };

/** Order numbers are shown as HH-000123 and invoices as INV-2026-000123. */
export const orderLabel = (n: number) => `HH-${String(n).padStart(6, "0")}`;
const invoiceLabel = (year: number, n: number) => `INV-${year}-${String(n).padStart(6, "0")}`;

/**
 * Pays for a reviewed attempt. In one transaction, with the shopper's row held:
 * an existing order is returned as it is; otherwise the bag is priced again and
 * must match what was reviewed; then the simulated payment runs. A failure is
 * recorded and returned as a normal result (throwing would undo the record),
 * and the bag stays. A success writes the order, its frozen items, the invoice,
 * the event, the simulated email and clears the bag, all together.
 */
export async function confirmCheckout(customerId: string, raw: unknown): Promise<Confirmation> {
  const parsed = confirmInput.safeParse(raw);
  if (!parsed.success) return { kind: "invalid" };
  const { attemptId, reference, method, outcome } = parsed.data;
  const [policy, gstBps, packingWaitMs] = await Promise.all([getPolicy(), getGstBps(), getPackingWaitMs()]);

  return getDb().$transaction(async (tx): Promise<Confirmation> => {
    await lock(tx, customerId);

    const attempt = await tx.checkoutAttempt.findFirst({ where: { id: attemptId, customerId, purpose: "PURCHASE" }, include: { order: true } });
    if (!attempt) return { kind: "invalid" };
    // A repeat of an order that already went through returns that order, even though the bag is now empty.
    if (attempt.order) return { kind: "confirmed", orderId: attempt.order.id, orderNumber: attempt.order.orderNumber };
    if (attempt.status !== "OPEN") return { kind: "review", reason: "CART_CHANGED" };

    const earlier = await tx.paymentAttempt.findUnique({ where: { reference } });
    if (earlier) {
      // The same reference may only repeat the same payment; its recorded result is returned.
      const same = earlier.checkoutAttemptId === attempt.id && earlier.method === method && earlier.outcome === outcome;
      return same && earlier.outcome === "FAILURE" ? { kind: "failed", reference } : { kind: "invalid" };
    }

    const customer = await tx.customer.findUniqueOrThrow({ where: { id: customerId }, select: { cartVersion: true, email: true } });
    if (customer.cartVersion !== attempt.cartVersion) return { kind: "review", reason: "CART_CHANGED" };
    const priced = await priceBag(tx, customerId, policy, gstBps);
    if (!priced.ok) return { kind: "review", reason: "UNAVAILABLE" };
    if (priced.hash !== attempt.quoteHash) return { kind: "review", reason: "QUOTE_CHANGED" };
    const quote = storedQuote.safeParse(attempt.quoteJson);
    if (!quote.success) return { kind: "invalid" };
    const { input } = quote.data;
    const { pricing } = priced;

    await tx.paymentAttempt.create({ data: { checkoutAttemptId: attempt.id, reference, method, amountPaise: BigInt(pricing.totalPaise), outcome } });
    if (outcome === "FAILURE") return { kind: "failed", reference };

    const now = new Date();
    const promised = promisedDate(now, pricing.days);
    const order = await tx.order.create({
      data: {
        customerId,
        checkoutAttemptId: attempt.id,
        purchasedCartVersion: attempt.cartVersion,
        confirmedAt: now,
        addressSnapshot: json({ delivery: input.delivery, billing: input.billing }),
        policySnapshot: json({ pricing: pricing.policy, gstBps: pricing.gstBps }),
        giftWrap: input.gift.wrap,
        giftMessage: input.gift.wrap && input.gift.message ? input.gift.message : null,
        hidePrices: input.gift.wrap && input.gift.hidePrices,
        promisedDate: new Date(promised.iso),
        // Ready pieces are packed after the wait. An order with a made-to-order piece waits for the weaver instead.
        nextDueAt: pricing.lines.some((l) => l.config.stitching !== null || l.config.customColour !== null) ? null : new Date(now.getTime() + packingWaitMs),
        totalPaise: BigInt(pricing.totalPaise),
        items: {
          create: pricing.lines.map((l) => {
            const customised = l.config.stitching !== null || l.config.customColour !== null;
            const each = { basePaise: l.unitBasePaise, stitchingPaise: l.stitchingPaise / l.quantity, colourPaise: l.colourPaise / l.quantity };
            return {
              lineNumber: l.lineNumber,
              productId: l.productId,
              sourceVariantId: l.variantId,
              weaverId: l.weaverId,
              productName: l.name,
              weaverName: l.weaverName,
              weave: l.weave,
              state: l.state,
              fabric: l.fabric,
              productSnapshot: json({ sku: l.sku, colour: l.colour, size: l.size, imageKey: l.imageKey }),
              // The measurements are frozen with the line, so they stay on the order whatever happens to the bag.
              configSnapshot: json({ ...l.config, measurements: input.measurements[l.cartLineId] ?? null, measurementUnit: "quarter-inch" }),
              customised,
              quantity: l.quantity,
              unitPricePaise: BigInt(l.unitBasePaise),
              stitchingPaise: BigInt(l.stitchingPaise),
              colourPaise: BigInt(l.colourPaise),
              taxPaise: BigInt(l.taxPaise),
              paidPaise: BigInt(l.totalPaise),
              unitAllocations: json(Array.from({ length: l.quantity }, () => each)),
              // One production job per made-to-order line, due on the order's promised date.
              ...(customised ? { productionJob: { create: { weaverId: l.weaverId, dueDate: new Date(promised.iso) } } } : {}),
            };
          }),
        },
      },
      select: { id: true, orderNumber: true },
    });

    const billTo = input.billing ?? input.delivery;
    const number = invoiceLabel(Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(now)), order.orderNumber);
    await tx.invoice.create({
      data: {
        orderId: order.id,
        invoiceNumber: number,
        taxPaise: BigInt(pricing.taxPaise),
        totalPaise: BigInt(pricing.totalPaise),
        issuedAt: now,
        snapshot: json({
          orderNumber: orderLabel(order.orderNumber),
          billTo,
          shipTo: input.delivery,
          gstBps: pricing.gstBps,
          payment: { method, reference },
          lines: pricing.lines.map((l) => ({
            name: l.name,
            weaverName: l.weaverName,
            colour: l.colour,
            size: l.size,
            stitching: stitchingSummary(l.config.stitching),
            customColour: l.config.customColour,
            quantity: l.quantity,
            unitBasePaise: l.unitBasePaise,
            stitchingPaise: l.stitchingPaise,
            colourPaise: l.colourPaise,
            totalPaise: l.totalPaise,
            taxPaise: l.taxPaise,
          })),
        }),
      },
    });
    await tx.orderEvent.create({
      data: { orderId: order.id, eventKey: `order:${order.id}:placed`, type: "PLACED", actorKind: "CUSTOMER", actorId: customerId, data: json({ totalPaise: pricing.totalPaise }) },
    });
    // The Mail Outbox stands in for email. One message per order, however often confirmation is opened.
    await tx.mailMessage.create({
      data: {
        eventKey: `order-confirmation:${order.id}`,
        recipient: customer.email,
        template: "order-confirmation",
        subject: `Your HandloomHaat order ${orderLabel(order.orderNumber)} is confirmed`,
        body: `Thank you for your order ${orderLabel(order.orderNumber)}. Paid ${pricing.totalPaise / 100} rupees by ${method}. Delivery by ${promised.label}. Invoice ${number}.`,
      },
    });
    if (input.saveAddress) {
      await tx.address.create({ data: { customerId, label: input.delivery.city, ...input.delivery, line2: input.delivery.line2 || null } });
    }

    await tx.cartLine.deleteMany({ where: { customerId } });
    await tx.customer.update({ where: { id: customerId }, data: { cartVersion: { increment: 1 } } });
    await tx.checkoutAttempt.update({ where: { id: attempt.id }, data: { status: "CONFIRMED" } });
    return { kind: "confirmed", orderId: order.id, orderNumber: order.orderNumber };
  });
}

// ───────────────────────────── Reading ─────────────────────────────

/** The bag priced for the checkout page, with the shopper's saved addresses. Null when there is nothing to buy. */
export async function getCheckoutPage(customerId: string): Promise<
  | { ok: true; pricing: Pricing; deliveryLabel: string; addresses: (AddressData & { id: string })[]; hasPrefill: boolean }
  | { ok: false; reason: "empty" | "unavailable" }
> {
  const db = getDb();
  const [policy, gstBps] = await Promise.all([getPolicy(), getGstBps()]);
  const [priced, rows] = await Promise.all([priceBag(db, customerId, policy, gstBps), db.address.findMany({ where: { customerId }, orderBy: { createdAt: "desc" } })]);
  if (!priced.ok) return priced;
  const addresses = rows.flatMap((r) => {
    const parsed = addressSchema.safeParse({ ...r, line2: r.line2 ?? "" });
    return parsed.success ? [{ id: r.id, ...parsed.data }] : [];
  });
  return { ok: true, pricing: priced.pricing, deliveryLabel: promisedDate(new Date(), priced.pricing.days).label, addresses, hasPrefill: addresses.length > 0 };
}

export type OrderLineView = {
  name: string;
  weaverName: string;
  colour: string;
  size: string;
  stitching: string;
  customColour: string | null;
  quantity: number;
  unitBasePaise: number;
  stitchingPaise: number;
  colourPaise: number;
  totalPaise: number;
  imageUrl: string | null;
  imageSrcSet?: string;
  /** Inches by name, as the shopper entered them. */
  measurements: { key: string; inches: string }[] | null;
};

export type OrderView = {
  id: string;
  number: string;
  status: string;
  placedLabel: string;
  promisedLabel: string;
  totalPaise: number;
  taxPaise: number;
  gstBps: number;
  lines: OrderLineView[];
  delivery: AddressData;
  billing: AddressData | null;
  gift: { wrap: boolean; message: string; hidePrices: boolean };
  payment: { method: Method; reference: string } | null;
  invoiceNumber: string | null;
};

const snapshotAddresses = z.object({ delivery: addressSchema, billing: addressSchema.nullable() });
const itemConfig = lineConfigSchema.extend({ measurements: z.record(z.string(), z.number()).nullable().optional() });
const itemProduct = z.object({ colour: z.string(), size: z.string(), imageKey: z.string().nullable() });
const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...opts }).format(d);

/** An order, only for the shopper who placed it. Someone else's order, or a made-up ID, is simply not found. */
export async function getOrder(customerId: string, orderId: string): Promise<OrderView | null> {
  if (!z.uuid().safeParse(orderId).success) return null;
  const order = await getDb().order.findFirst({
    where: { id: orderId, customerId },
    include: {
      items: { orderBy: { lineNumber: "asc" } },
      invoice: { select: { invoiceNumber: true, taxPaise: true } },
      checkoutAttempt: { include: { payments: { where: { outcome: "SUCCESS" }, take: 1 } } },
    },
  });
  if (!order) return null;
  const addresses = snapshotAddresses.safeParse(order.addressSnapshot);
  const policy = z.object({ gstBps: z.number() }).safeParse(order.policySnapshot);
  if (!addresses.success || !policy.success) return null;
  const paid = order.checkoutAttempt.payments[0];

  return {
    id: order.id,
    number: orderLabel(order.orderNumber),
    status: order.status,
    placedLabel: fmt(order.confirmedAt, { day: "numeric", month: "long", year: "numeric" }),
    promisedLabel: fmt(order.promisedDate, { day: "numeric", month: "long" }),
    totalPaise: Number(order.totalPaise),
    taxPaise: Number(order.invoice?.taxPaise ?? 0),
    gstBps: policy.data.gstBps,
    lines: order.items.map((item) => {
      const config = itemConfig.safeParse(item.configSnapshot);
      const product = itemProduct.safeParse(item.productSnapshot);
      const measured = config.success ? config.data.measurements : null;
      return {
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
        totalPaise: Number(item.paidPaise),
        imageUrl: product.success && product.data.imageKey ? mediaUrl(product.data.imageKey) : null,
        imageSrcSet: product.success && product.data.imageKey ? thumbnailSrcSet(product.data.imageKey) : undefined,
        // The database does not keep key order, so the form's own order is used.
        measurements: measured ? MEASUREMENT_FIELDS.filter((f) => f.key in measured).map((f) => ({ key: f.key, inches: (measured[f.key] / 4).toString() })) : null,
      };
    }),
    delivery: addresses.data.delivery,
    billing: addresses.data.billing,
    gift: { wrap: order.giftWrap, message: order.giftMessage ?? "", hidePrices: order.hidePrices },
    payment: paid ? { method: paid.method, reference: paid.reference } : null,
    invoiceNumber: order.invoice?.invoiceNumber ?? null,
  };
}

const invoiceAddress = addressSchema;
const invoiceSnapshot = z.object({
  orderNumber: z.string(),
  billTo: invoiceAddress,
  shipTo: invoiceAddress,
  gstBps: z.number(),
  payment: z.object({ method: z.enum(PAYMENT_METHODS), reference: z.string() }),
  lines: z.array(
    z.object({
      name: z.string(),
      weaverName: z.string(),
      colour: z.string(),
      size: z.string(),
      stitching: z.string(),
      customColour: z.string().nullable(),
      quantity: z.number(),
      unitBasePaise: z.number(),
      stitchingPaise: z.number(),
      colourPaise: z.number(),
      totalPaise: z.number(),
      taxPaise: z.number(),
    }),
  ),
});
export type InvoiceView = z.infer<typeof invoiceSnapshot> & { invoiceNumber: string; issuedLabel: string; totalPaise: number; taxPaise: number };

/**
 * The invoice as it was issued, read from its own snapshot and never from the
 * product pages, so later edits cannot change it. It is always priced, even
 * when the parcel hides prices for a gift. Only the buyer can open it.
 */
export async function getInvoice(customerId: string, orderId: string): Promise<InvoiceView | null> {
  if (!z.uuid().safeParse(orderId).success) return null;
  const row = await getDb().invoice.findFirst({ where: { orderId, order: { customerId } } });
  const snapshot = row ? invoiceSnapshot.safeParse(row.snapshot) : null;
  if (!row || !snapshot?.success) return null;
  return {
    ...snapshot.data,
    invoiceNumber: row.invoiceNumber,
    issuedLabel: fmt(row.issuedAt, { day: "numeric", month: "long", year: "numeric" }),
    totalPaise: Number(row.totalPaise),
    taxPaise: Number(row.taxPaise),
  };
}
