import "server-only";
import { PASSPORT_SELECT, passportOf } from "@/modules/catalog/passport";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { lineConfigSchema, stitchingSummary } from "@/modules/cart/config";
import { flagPayment, issueInvoice, recordVerification } from "@/modules/finance/invoice";
import { mediaUrl } from "@/modules/content/media";
import { thumbnailSrcSet } from "@/modules/storefront/picture";
import { getGstBps, getPolicy } from "@/modules/pricing/policy";
import { promisedDate } from "@/modules/pricing/quote";
import {
  addressSchema,
  benefitSelectionSchema,
  giftSchema,
  NO_BENEFITS,
  type BenefitView,
  validateCheckout,
  MEASUREMENT_FIELDS,
  PAYMENT_METHODS,
  type AddressData,
  type Method,
} from "./contracts";
import { getPackingWaitMs, getShippingStepMs } from "@/modules/fulfilment/settings";
import { priceBag, type Pricing } from "./pricing";
import { shareProportional } from "@/modules/pricing/benefits";
import { spendGiftCoupon, spendPoints } from "@/modules/loyalty/service";
import { lockLimitedOffers, recordRedemption } from "@/modules/offers/service";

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
  // Older attempts had no benefits; they read as none.
  benefits: benefitSelectionSchema.default(NO_BENEFITS),
});
const storedQuote = z.object({ input: storedInput });

// ───────────────────────────── Review ─────────────────────────────

export type ReviewResult =
  | { ok: true; attemptId: string; totalPaise: number; taxPaise: number; deliveryLabel: string }
  | { ok: false; reason: "empty" | "unavailable" }
  | { ok: false; reason: "invalid"; errors: Record<string, string> }
  /** The code, points or gift coupon asked for cannot be used. The errors are keyed "code", "points" or "gift". */
  | { ok: false; reason: "benefits"; errors: Record<string, string> };

/** The benefits the form asked for, read leniently: anything unreadable is treated as none and caught by the form check. */
function askedBenefits(raw: unknown) {
  const parsed = benefitSelectionSchema.safeParse((typeof raw === "object" && raw !== null ? (raw as { benefits?: unknown }).benefits : undefined) ?? {});
  return parsed.success ? parsed.data : NO_BENEFITS;
}

/** What is wrong with the benefits the shopper asked for: a rejected code, or points or a coupon that cannot be used. */
function benefitErrors(b: Pricing["benefits"]): Record<string, string> {
  const errors: Record<string, string> = {};
  if (b.code.state === "REJECTED") errors.code = b.code.reason;
  if (b.selection.points > b.pointsUsed) errors.points = b.pointsLimit === 0 ? "none" : "limit";
  if (b.selection.gift && b.couponPaise === 0) errors.gift = "unavailable";
  return errors;
}

/**
 * Checks the form against the bag and freezes the price the shopper is about to
 * pay as a checkout attempt. Earlier open attempts are set aside. Nothing is
 * charged and the bag is untouched.
 */
export async function reviewCheckout(customerId: string, raw: unknown): Promise<ReviewResult> {
  const [policy, gstBps] = await Promise.all([getPolicy(), getGstBps()]);
  return getDb().$transaction(async (tx): Promise<ReviewResult> => {
    await lock(tx, customerId);
    const priced = await priceBag(tx, customerId, policy, gstBps, askedBenefits(raw));
    if (!priced.ok) return priced;

    const stitched = priced.pricing.lines.filter((l) => l.config.stitching && !l.config.measurements).map((l) => ({ id: l.cartLineId, sleeveless: l.sleeveless }));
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

    // A code that cannot be used, or more points than may be spent, is told to the shopper now, not silently dropped.
    const problems = benefitErrors(priced.pricing.benefits);
    if (Object.keys(problems).length > 0) return { ok: false, reason: "benefits", errors: problems };

    const customer = await tx.customer.findUniqueOrThrow({ where: { id: customerId }, select: { cartVersion: true } });
    await tx.checkoutAttempt.updateMany({ where: { customerId, status: "OPEN", purpose: "PURCHASE" }, data: { status: "SUPERSEDED" } });
    const attempt = await tx.checkoutAttempt.create({
      data: {
        customerId,
        cartVersion: customer.cartVersion,
        quoteHash: priced.hash,
        quoteJson: json({
          totalPaise: priced.pricing.payablePaise,
          input: { delivery, saveAddress: data.addressId === null && data.saveAddress, billing: data.billing, gift: data.gift, measurements: quarters, benefits: data.benefits },
        }),
      },
      select: { id: true },
    });
    return {
      ok: true,
      attemptId: attempt.id,
      totalPaise: priced.pricing.payablePaise,
      taxPaise: priced.pricing.taxPaise,
      deliveryLabel: promisedDate(new Date(), priced.pricing.days).label,
    };
  });
}

/** What the checkout shows for a chosen code, points and gift coupon, priced now. Nothing is saved or spent. */
export async function previewBenefits(customerId: string, raw: unknown): Promise<{ ok: true; view: BenefitView } | { ok: false }> {
  const parsed = benefitSelectionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false };
  const [policy, gstBps] = await Promise.all([getPolicy(), getGstBps()]);
  const priced = await priceBag(getDb(), customerId, policy, gstBps, parsed.data);
  return priced.ok ? { ok: true, view: benefitView(priced.pricing) } : { ok: false };
}

export function benefitView(pricing: Pricing): BenefitView {
  const b = pricing.benefits;
  return {
    member: b.member,
    tier: b.tier,
    grossPaise: pricing.grossPaise,
    discountPaise: b.discountPaise,
    pointsPaise: b.pointsPaise,
    couponPaise: b.couponPaise,
    payablePaise: pricing.payablePaise,
    taxPaise: pricing.taxPaise,
    pointsUsed: b.pointsUsed,
    pointsLimit: b.pointsLimit,
    pointsAvailable: b.pointsAvailable,
    giftBalancePaise: b.giftBalancePaise,
    giftLimitPaise: b.couponLimitPaise,
    winner: b.winner ? { name: b.winner.name, code: b.winner.code, savingPaise: b.winner.savingPaise } : null,
    excluded: b.excluded ? { name: b.excluded.name, code: b.excluded.code, savingPaise: b.excluded.savingPaise } : null,
    code: b.code.state === "REJECTED" ? { state: "REJECTED", reason: b.code.reason } : { state: b.code.state },
    lines: pricing.lines.map((l) => ({ id: l.cartLineId, discountPaise: l.discountPaise, pointsPaise: l.pointsPaise, couponPaise: l.couponPaise, payablePaise: l.paidPaise })),
  };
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
  const [policy, gstBps, packingWaitMs, shippingStepMs] = await Promise.all([getPolicy(), getGstBps(), getPackingWaitMs(), getShippingStepMs()]);

  return getDb().$transaction(async (tx): Promise<Confirmation> => {
    await lock(tx, customerId);
    // Offers with a total limit are shared by every shopper, so they are held (in ID order) while use is counted.
    await lockLimitedOffers(tx);

    const attempt = await tx.checkoutAttempt.findFirst({ where: { id: attemptId, customerId, purpose: "PURCHASE" }, include: { order: true } });
    if (!attempt) return { kind: "invalid" };
    // A repeat of an order that already went through returns that order, even though the bag is now empty.
    if (attempt.order) return { kind: "confirmed", orderId: attempt.order.id, orderNumber: attempt.order.orderNumber };
    if (attempt.status !== "OPEN") return { kind: "review", reason: "CART_CHANGED" };

    const earlier = await tx.paymentAttempt.findUnique({ where: { reference } });
    if (earlier) {
      // The same reference may only repeat the same payment; its recorded result is returned.
      const same = earlier.checkoutAttemptId === attempt.id && earlier.method === method && earlier.outcome === outcome;
      if (same) return earlier.outcome === "FAILURE" ? { kind: "failed", reference } : { kind: "invalid" };
      // Returned, not thrown, so the flag is kept.
      await flagPayment(tx, earlier.id, "This reference was sent again for a different payment, which was refused");
      return { kind: "invalid" };
    }

    const customer = await tx.customer.findUniqueOrThrow({ where: { id: customerId }, select: { cartVersion: true, email: true } });
    if (customer.cartVersion !== attempt.cartVersion) return { kind: "review", reason: "CART_CHANGED" };
    const quote = storedQuote.safeParse(attempt.quoteJson);
    if (!quote.success) return { kind: "invalid" };
    const { input } = quote.data;
    // The bag is priced again with the offer, points and coupon the shopper reviewed. If the code expired, a limit was
    // reached or the balance moved, the price differs from the reviewed one and the shopper is sent back to review it.
    const priced = await priceBag(tx, customerId, policy, gstBps, input.benefits);
    if (!priced.ok) return { kind: "review", reason: "UNAVAILABLE" };
    if (priced.hash !== attempt.quoteHash) return { kind: "review", reason: "QUOTE_CHANGED" };
    const { pricing } = priced;
    const { benefits } = pricing;

    // Nothing is taken from a shopper who owes nothing: no payment is simulated and none is recorded.
    // A failed payment writes only its own record. No points, coupon or offer use is taken until the order succeeds.
    const owes = pricing.payablePaise > 0;
    if (owes) {
      await tx.paymentAttempt.create({ data: { checkoutAttemptId: attempt.id, reference, method, amountPaise: BigInt(pricing.payablePaise), outcome } });
      if (outcome === "FAILURE") return { kind: "failed", reference };
    }

    const now = new Date();
    const promised = promisedDate(now, pricing.days);
    // Each line keeps its craft passport as bought.
    const facts = new Map(
      (await tx.product.findMany({ where: { id: { in: pricing.lines.map((l) => l.productId) } }, select: { id: true, category: { select: { name: true } }, ...PASSPORT_SELECT } })).map((p) => [p.id, p]),
    );
    const order = await tx.order.create({
      data: {
        customerId,
        checkoutAttemptId: attempt.id,
        purchasedCartVersion: attempt.cartVersion,
        confirmedAt: now,
        addressSnapshot: json({ delivery: input.delivery, billing: input.billing }),
        policySnapshot: json({
          pricing: pricing.policy,
          gstBps: pricing.gstBps,
          // Timing as bought: a later change of the settings leaves this order alone.
          packingWaitMs,
          shippingStepMs,
          benefits: {
            offer: benefits.winner ? { id: benefits.winner.offerId, name: benefits.winner.name, code: benefits.winner.code } : null,
            pointValuePaise: benefits.pointValuePaise,
            pointsUsed: benefits.pointsUsed,
          },
        }),
        giftWrap: input.gift.wrap,
        giftMessage: input.gift.wrap && input.gift.message ? input.gift.message : null,
        hidePrices: input.gift.wrap && input.gift.hidePrices,
        promisedDate: new Date(promised.iso),
        // Ready pieces are packed after the wait. An order with a made-to-order piece waits for the weaver instead.
        nextDueAt: pricing.lines.some((l) => l.config.stitching !== null || l.config.customColour !== null) ? null : new Date(now.getTime() + packingWaitMs),
        totalPaise: BigInt(pricing.payablePaise),
        items: {
          create: pricing.lines.map((l) => {
            const customised = l.config.stitching !== null || l.config.customColour !== null;
            // Each unit carries an equal share of the line's benefits, to the paise, so a partial return can be worked out later.
            const units = Array.from({ length: l.quantity }, () => 1);
            const discountEach = shareProportional(l.discountPaise, units);
            const pointsEach = shareProportional(l.pointsPaise, units);
            const couponEach = shareProportional(l.couponPaise, units);
            const each = units.map((_, i) => ({
              basePaise: l.unitBasePaise,
              stitchingPaise: l.stitchingPaise / l.quantity,
              colourPaise: l.colourPaise / l.quantity,
              discountPaise: discountEach[i],
              pointsPaise: pointsEach[i],
              couponPaise: couponEach[i],
            }));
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
              productSnapshot: json({ sku: l.sku, colour: l.colour, size: l.size, imageKey: l.imageKey, category: facts.get(l.productId)?.category?.name, passport: passportOf(facts.get(l.productId) ?? {}, l.weaverName) }),
              // The measurements are frozen with the line, so they stay on the order whatever happens to the bag.
              configSnapshot: json({ ...l.config, measurements: input.measurements[l.cartLineId] ?? l.config.measurements ?? null, measurementUnit: "quarter-inch" }),
              customised,
              quantity: l.quantity,
              unitPricePaise: BigInt(l.unitBasePaise),
              stitchingPaise: BigInt(l.stitchingPaise),
              colourPaise: BigInt(l.colourPaise),
              discountPaise: BigInt(l.discountPaise),
              pointsPaise: BigInt(l.pointsPaise),
              couponPaise: BigInt(l.couponPaise),
              taxPaise: BigInt(l.taxPaise),
              paidPaise: BigInt(l.paidPaise),
              unitAllocations: json(each),
              // One production job per made-to-order line, due on the order's promised date.
              ...(customised ? { productionJob: { create: { weaverId: l.weaverId, dueDate: new Date(promised.iso) } } } : {}),
            };
          }),
        },
      },
      select: { id: true, orderNumber: true, items: { select: { id: true, lineNumber: true } } },
    });

    // Offer, points and gift coupon are used once, together with the order. The unique keys make a repeat add nothing.
    if (benefits.winner) await recordRedemption(tx, { offerId: benefits.winner.offerId, orderId: order.id, customerId, discountPaise: benefits.discountPaise });
    if (benefits.membershipId && benefits.pointsUsed > 0) {
      const perLine = pricing.lines.flatMap((l) => {
        const item = order.items.find((i) => i.lineNumber === l.lineNumber);
        return item && l.pointsPaise > 0 ? [{ orderItemId: item.id, points: l.pointsPaise / benefits.pointValuePaise }] : [];
      });
      // The shopper's row is held and the balance was just read in this transaction, so this cannot be short; if it is, undo everything.
      if (!(await spendPoints(tx, benefits.membershipId, perLine, now))) throw new Error("Points balance changed during checkout");
    }
    if (benefits.giftCouponId) await spendGiftCoupon(tx, benefits.giftCouponId, order.id, benefits.couponPaise);

    const billTo = input.billing ?? input.delivery;
    if (owes) await recordVerification(tx, { orderId: order.id, reference, amountPaise: pricing.payablePaise, at: now });
    const number = await issueInvoice(tx, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      at: now,
      taxPaise: pricing.taxPaise,
      totalPaise: pricing.payablePaise,
      snapshot: json({
        orderNumber: orderLabel(order.orderNumber),
        billTo,
        shipTo: input.delivery,
        gstBps: pricing.gstBps,
        payment: owes ? { method, reference } : null,
        // The invoice shows tax on the amount after the offer; points and the gift coupon only change how it was paid.
        totals: {
          grossPaise: pricing.grossPaise,
          discountPaise: benefits.discountPaise,
          offerName: benefits.winner?.name ?? null,
          offerCode: benefits.winner?.code ?? null,
          pointsPaise: benefits.pointsPaise,
          pointsUsed: benefits.pointsUsed,
          couponPaise: benefits.couponPaise,
          taxBasePaise: pricing.grossPaise - benefits.discountPaise,
          payablePaise: pricing.payablePaise,
        },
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
          discountPaise: l.discountPaise,
          pointsPaise: l.pointsPaise,
          couponPaise: l.couponPaise,
          paidPaise: l.paidPaise,
          taxPaise: l.taxPaise,
        })),
      }),
    });
    await tx.orderEvent.create({
      data: { orderId: order.id, eventKey: `order:${order.id}:placed`, type: "PLACED", actorKind: "CUSTOMER", actorId: customerId, data: json({ totalPaise: pricing.payablePaise }) },
    });
    // The Mail Outbox stands in for email. One message per order, however often confirmation is opened.
    await tx.mailMessage.create({
      data: {
        eventKey: `order-confirmation:${order.id}`,
        recipient: customer.email,
        template: "order-confirmation",
        subject: `Your HandloomHaat order ${orderLabel(order.orderNumber)} is confirmed`,
        body: `Thank you for your order ${orderLabel(order.orderNumber)}. ${owes ? `Paid ${pricing.payablePaise / 100} rupees by ${method}.` : "Nothing was left to pay."} Delivery by ${promised.label}. Invoice ${number}.`,
      },
    });
    if (input.saveAddress) {
      // The first address a shopper saves becomes their default.
      const first = (await tx.address.count({ where: { customerId } })) === 0;
      await tx.address.create({ data: { customerId, label: input.delivery.city, ...input.delivery, line2: input.delivery.line2 || null, isDefault: first } });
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
  | { ok: true; pricing: Pricing; benefits: BenefitView; deliveryLabel: string; addresses: (AddressData & { id: string })[]; hasPrefill: boolean }
  | { ok: false; reason: "empty" | "unavailable" }
> {
  const db = getDb();
  const [policy, gstBps] = await Promise.all([getPolicy(), getGstBps()]);
  const [priced, rows] = await Promise.all([priceBag(db, customerId, policy, gstBps), db.address.findMany({ where: { customerId }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] })]);
  if (!priced.ok) return priced;
  const addresses = rows.flatMap((r) => {
    const parsed = addressSchema.safeParse({ ...r, line2: r.line2 ?? "" });
    return parsed.success ? [{ id: r.id, ...parsed.data }] : [];
  });
  return { ok: true, pricing: priced.pricing, benefits: benefitView(priced.pricing), deliveryLabel: promisedDate(new Date(), priced.pricing.days).label, addresses, hasPrefill: addresses.length > 0 };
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
  // Null when the order had nothing left to pay.
  payment: z.object({ method: z.enum(PAYMENT_METHODS), reference: z.string() }).nullable(),
  totals: z.object({
    grossPaise: z.number(),
    discountPaise: z.number(),
    offerName: z.string().nullable(),
    offerCode: z.string().nullable(),
    pointsPaise: z.number(),
    pointsUsed: z.number(),
    couponPaise: z.number(),
    // Only on a replacement order: what was paid for the piece it replaces.
    exchangeCreditPaise: z.number().default(0),
    taxBasePaise: z.number(),
    payablePaise: z.number(),
  }),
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
      discountPaise: z.number(),
      pointsPaise: z.number(),
      couponPaise: z.number(),
      paidPaise: z.number(),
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
  return row ? invoiceView(row) : null;
}

/** A saved invoice as it is shown. The caller has already decided who may see it. Null if the saved record is unreadable. */
export function invoiceView(row: { snapshot: unknown; invoiceNumber: string; issuedAt: Date; totalPaise: bigint; taxPaise: bigint }): InvoiceView | null {
  const snapshot = invoiceSnapshot.safeParse(row.snapshot);
  if (!snapshot.success) return null;
  return {
    ...snapshot.data,
    invoiceNumber: row.invoiceNumber,
    issuedLabel: fmt(row.issuedAt, { day: "numeric", month: "long", year: "numeric" }),
    totalPaise: Number(row.totalPaise),
    taxPaise: Number(row.taxPaise),
  };
}

// ───────────────────── The bag as the Offers page sees it ────────────

export type BagBenefits = { lines: { name: string; quantity: number; totalPaise: number }[]; view: BenefitView };

/**
 * The shopper's real bag with only the automatic offers applied, priced by the same
 * function as checkout. Null when the bag is empty or has something that can no longer be bought.
 */
export async function getBagBenefits(customerId: string): Promise<BagBenefits | null> {
  const [policy, gstBps] = await Promise.all([getPolicy(), getGstBps()]);
  const priced = await priceBag(getDb(), customerId, policy, gstBps);
  if (!priced.ok) return null;
  return { lines: priced.pricing.lines.map((l) => ({ name: l.name, quantity: l.quantity, totalPaise: l.totalPaise })), view: benefitView(priced.pricing) };
}
