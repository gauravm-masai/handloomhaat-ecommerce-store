// Sample orders, refunds, visits and tickets for the 60 days before today, so the Business
// Owner's reports have something to show. All shoppers are fictional, use
// @reports.invalid addresses and have no password. Running it twice adds nothing.
//   npm run demo:analytics              add them
//   npm run demo:analytics -- --remove  take exactly these away again
// Refuses to run unless APP_ENV=development, so it can never touch production.
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");

const production = process.env.PRODUCTION_PROJECT_REF;
if (process.env.APP_ENV !== "development" || (production && process.env.DATABASE_URL?.includes(production))) {
  console.error("Refused: set APP_ENV=development in your own .env, and never point it at production.");
  process.exit(1);
}
const { getDb } = await import("../src/lib/db");
const { istDate, istDayStart } = await import("../src/modules/marketing/rules");
const { addDays } = await import("../src/modules/analytics/period");
const { purgeShopper } = await import("../tests/support/db");

const db = getDb();
const DOMAIN = "@reports.invalid";
const SHOPPERS = 24;
const IDLE_DAYS = [45, 12];
/** Marks the sample visits, so only they are removed. */
const VISIT = "sample:visit:";

const existing = await db.customer.findMany({ where: { email: { endsWith: DOMAIN, startsWith: "sample" } }, select: { id: true } });

if (process.argv.includes("--remove")) {
  for (const { id } of existing) {
    await purgeShopper(db, id);
    await db.customer.delete({ where: { id } });
  }
  await db.funnelEvent.deleteMany({ where: { eventKey: { startsWith: VISIT } } });
  await db.offer.deleteMany({ where: { code: { startsWith: "SAMPLE" } } });
  await db.campaign.deleteMany({ where: { name: { startsWith: "Sample " } } });
  console.log(`Sample shoppers removed, with everything they bought: ${existing.length}.`);
} else if (existing.length > 0) {
  console.log("Sample data is already there. Nothing was added. Use --remove first to make it again.");
} else {
  await add();
}
await db.$disconnect();

async function add() {
  const all = await db.variant.findMany({
    where: { active: true, product: { status: "PUBLISHED", weaverId: { not: null }, memberOnly: false } },
    orderBy: { sku: "asc" },
    select: { id: true, sku: true, colour: true, size: true, pricePaise: true, product: { select: { id: true, name: true, weave: true, state: true, fabric: true, stitchingAllowed: true, category: { select: { name: true } }, weaver: { select: { id: true, name: true } } } } },
  });
  // Spread across the whole catalogue, so several weaves and categories sell.
  const step = Math.max(1, Math.floor(all.length / 24));
  const variants = all.filter((_, i) => i % step === 0);
  if (variants.length === 0) throw new Error("Load the catalogue first: there is nothing to order.");

  const shoppers: { id: string; name: string }[] = [];
  for (let n = 1; n <= SHOPPERS; n++) {
    const gone = n === 1;
    shoppers.push(
      await db.customer.create({
        data: {
          email: `sample${n}${DOMAIN}`,
          name: `Sample shopper ${n}`,
          birthDate: new Date("1990-01-01"),
          ...(gone ? { status: "DEACTIVATED" as const, deactivatedAt: new Date(), eraseAfter: new Date("2035-01-01") } : {}),
        },
        select: { id: true, name: true },
      }),
    );
  }

  const today = istDate(new Date());

  // Paused and switched off, so nothing shows in the store: they only give the reports a history.
  const starts = istDayStart(addDays(today, -90));
  const offers: string[] = [];
  for (const [i, name] of ["Sample festive edit", "Sample wedding season"].entries()) {
    const campaign = await db.campaign.create({ data: { name, startsAt: starts, paused: true }, select: { id: true } });
    const offer = await db.offer.create({
      data: { campaignId: campaign.id, name, code: `SAMPLE${i + 1}`, type: "PERCENT", percentBps: 1000, startsAt: starts, endsAt: istDayStart(today), active: false },
      select: { id: true },
    });
    offers.push(offer.id);
  }

  // Two in three shoppers are members, joining over the 60 days.
  const members = new Map<string, { id: string; joinedAt: Date }>();
  for (const [i, shopper] of shoppers.entries()) {
    if (i % 3 === 2) continue;
    const joinedAt = istDayStart(addDays(today, -(60 - i * 2)));
    const membership = await db.membership.create({ data: { customerId: shopper.id, joinedAt }, select: { id: true } });
    members.set(shopper.id, { id: membership.id, joinedAt });
  }

  const methods = ["UPI", "CARD", "NET_BANKING"] as const;
  let number = 0;

  for (let ago = 60; ago >= 1; ago--) {
    if (IDLE_DAYS.includes(ago)) continue;
    const day = addDays(today, -ago);
    // A little busier in the recent half, so the comparison shows a change.
    const count = 1 + ((ago * 7) % 3) + (ago <= 30 && ago % 2 === 0 ? 1 : 0);
    for (let k = 0; k < count; k++) {
      number++;
      const at = new Date(istDayStart(day).getTime() + (10 + k * 3) * 3_600_000);
      // The last eight shoppers arrive in the recent half, so there are first-time buyers.
      const shopper = shoppers[(number * 5) % (ago > 30 ? SHOPPERS - 8 : SHOPPERS)];
      // Every eleventh order has two pieces; every other one of those later has the second cancelled.
      const pieces = number % 11 === 0 ? 2 : 1;
      const picked = Array.from({ length: pieces }, (_, i) => variants[(number * 7 + ago + i * 5) % variants.length]);
      const cancelled = number % 17 === 0;
      const partly = pieces === 2 && number % 22 === 0 && !cancelled;
      const returned = !cancelled && !partly && number % 13 === 0;
      const lines = picked.map((v, i) => {
        const quantity = pieces === 1 && number % 9 === 0 ? 2 : 1;
        const base = v.pricePaise * BigInt(quantity);
        // Every sixth order is in a custom colour; every third stitchable piece has a blouse stitched.
        const colour = number % 6 === 0 ? base / 4n : 0n;
        const stitching = v.product.stitchingAllowed && number % 3 === 0 ? (base / 10n > 79_900n * BigInt(quantity) ? base / 10n : 79_900n * BigInt(quantity)) : 0n;
        const gross = base + colour + stitching;
        // One order is paid for wholly by a gift coupon.
        const coupon = number === 100 ? gross : 0n;
        // Every seventh order uses a campaign's offer: a tenth off the piece itself.
        const discount = number % 7 === 0 && coupon === 0n ? base / 10n : 0n;
        const tax = gross - discount - ((gross - discount) * 10_000n) / 11_800n;
        const custom = colour > 0n || stitching > 0n;
        return { v, quantity, gross, colour, stitching, custom, coupon, discount, paid: gross - coupon - discount, tax, cancelled: !custom && (cancelled || (partly && i === 1)) };
      });
      const sum = (pick: (l: (typeof lines)[number]) => bigint) => lines.reduce((total, l) => total + pick(l), 0n);
      const allCancelled = lines.every((l) => l.cancelled);
      // Made-to-order work is ready four days after the order; every fourth such order is still unfinished.
      const madeToOrder = lines.some((l) => l.custom);
      const unfinished = madeToOrder && (ago <= 5 || number % 4 === 0);
      const readyAt = new Date(at.getTime() + 4 * 86_400_000);
      const dueDays = (l: (typeof lines)[number]) => 5 + (l.stitching > 0n ? 7 : 0) + (l.colour > 0n ? 15 : 0);
      const paid = sum((l) => l.paid);
      const method = methods[number % methods.length];
      const reference = `SAMPLE-${number}`;
      const address = { recipientName: shopper.name, phone: "9000000000", line1: "1 Sample Street", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };

      const attempt = await db.checkoutAttempt.create({
        data: { customerId: shopper.id, status: "CONFIRMED", cartVersion: BigInt(number), quoteJson: { sample: true }, quoteHash: `sample:${number}`, createdAt: at },
        select: { id: true },
      });
      if (paid > 0n) {
        if (number % 8 === 0) {
          await db.paymentAttempt.create({ data: { checkoutAttemptId: attempt.id, reference: `${reference}-FAILED`, method, amountPaise: paid, outcome: "FAILURE", occurredAt: new Date(at.getTime() - 60_000) } });
        }
        await db.paymentAttempt.create({ data: { checkoutAttemptId: attempt.id, reference, method, amountPaise: paid, outcome: "SUCCESS", occurredAt: at } });
      }

      const order = await db.order.create({
        data: {
          customerId: shopper.id,
          checkoutAttemptId: attempt.id,
          purchasedCartVersion: BigInt(number),
          status: allCancelled ? "CANCELLED" : unfinished ? "PLACED" : "DELIVERED",
          confirmedAt: at,
          addressSnapshot: { delivery: address, billing: null },
          policySnapshot: { sample: true, gstBps: 1800 },
          promisedDate: new Date(addDays(day, 5)),
          totalPaise: paid,
          items: {
            create: lines.map((l, i) => ({
              lineNumber: i + 1,
              productId: l.v.product.id,
              sourceVariantId: l.v.id,
              weaverId: l.v.product.weaver!.id,
              productName: l.v.product.name,
              weaverName: l.v.product.weaver!.name,
              weave: l.v.product.weave ?? "",
              state: l.v.product.state ?? "",
              fabric: l.v.product.fabric ?? "",
              productSnapshot: { sku: l.v.sku, colour: l.v.colour, size: l.v.size, imageKey: null, category: l.v.product.category?.name, passport: {} },
              configSnapshot: { stitching: l.stitching > 0n ? {} : null, customColour: l.colour > 0n ? "Sample shade" : null, measurements: null },
              customised: l.custom,
              ...(l.custom
                ? {
                    productionJob: {
                      create: {
                        weaverId: l.v.product.weaver!.id,
                        dueDate: new Date(addDays(day, dueDays(l))),
                        createdAt: at,
                        ...(unfinished ? {} : { state: "READY" as const, readyAt, readyByKind: "SYSTEM" as const }),
                      },
                    },
                  }
                : {}),
              colourPaise: l.colour,
              stitchingPaise: l.stitching,
              quantity: l.quantity,
              cancelledQuantity: l.cancelled ? l.quantity : 0,
              unitPricePaise: l.v.pricePaise,
              couponPaise: l.coupon,
              discountPaise: l.discount,
              taxPaise: l.tax,
              paidPaise: l.paid,
              unitAllocations: Array.from({ length: l.quantity }, () => ({ basePaise: Number(l.v.pricePaise), stitchingPaise: Number(l.stitching) / l.quantity, colourPaise: Number(l.colour) / l.quantity, discountPaise: Number(l.discount) / l.quantity, pointsPaise: 0, couponPaise: Number(l.coupon) / l.quantity })),
            })),
          },
        },
        select: { id: true, orderNumber: true, items: { orderBy: { lineNumber: "asc" }, select: { id: true } } },
      });

      // The shipping and cancellation history the reports read.
      const later = (hours: number) => new Date(at.getTime() + hours * 3_600_000);
      const event = (type: string, eventKey: string, occurredAt: Date) => ({ orderId: order.id, type, eventKey, occurredAt, actorKind: "SYSTEM" as const });
      const cancelledAt = later(1);
      const events = lines.flatMap((l, i) => (l.cancelled ? [event("ITEM_CANCELLED", `cancel:${order.items[i].id}`, cancelledAt)] : []));
      if (allCancelled) events.push(event("ORDER_CANCELLED", `order:${order.id}:CANCELLED`, cancelledAt));
      else if (!unfinished) {
        // Shipping starts once a made-to-order piece is ready.
        const wait = madeToOrder ? 96 : 0;
        for (const [type, hours] of [["PACKED", wait + 2], ["SHIPPED", wait + 20], ["DELIVERED", wait + 72]] as const) {
          if (later(hours) < new Date()) events.push(event(type, `order:${order.id}:${type}`, later(hours)));
        }
      }
      await db.orderEvent.createMany({ data: events });

      const discounted = sum((l) => l.discount);
      if (discounted > 0n) {
        await db.offerRedemption.create({ data: { offerId: offers[number % 2], orderId: order.id, customerId: shopper.id, discountPaise: discounted, createdAt: at } });
      }
      // A member earns on delivery, one point for ₹100, except on discounted pieces. Some points are later used.
      const member = members.get(shopper.id);
      const delivered = events.find((e) => e.type === "DELIVERED");
      if (member && delivered && member.joinedAt <= at && discounted === 0n && paid >= 10_000n) {
        const points = Number(paid / 10_000n);
        const lot = await db.pointsEntry.create({
          data: { membershipId: member.id, eventKey: `sample:earn:${number}`, kind: "EARN", points, qualifyingSpendPaise: paid, orderItemId: order.items[0].id, createdAt: delivered.occurredAt, expiresAt: new Date(delivered.occurredAt.getTime() + 365 * 86_400_000) },
          select: { id: true },
        });
        if (number % 5 === 0) {
          const used = new Date(delivered.occurredAt.getTime() + 86_400_000);
          if (used < new Date()) await db.pointsEntry.create({ data: { membershipId: member.id, eventKey: `sample:redeem:${number}`, kind: "REDEEM", points: -Math.ceil(points / 2), sourceLotId: lot.id, createdAt: used } });
        }
      }

      await db.invoice.create({
        data: {
          orderId: order.id,
          invoiceNumber: `INV-${day.slice(0, 4)}-${String(order.orderNumber).padStart(6, "0")}`,
          taxPaise: sum((l) => l.tax),
          totalPaise: paid,
          issuedAt: at,
          snapshot: {
            orderNumber: `HH-${order.orderNumber}`,
            billTo: address,
            shipTo: address,
            gstBps: 1800,
            payment: paid > 0n ? { method, reference } : null,
            totals: { grossPaise: Number(sum((l) => l.gross)), discountPaise: Number(sum((l) => l.discount)), offerName: null, offerCode: null, pointsPaise: 0, pointsUsed: 0, couponPaise: Number(sum((l) => l.coupon)), taxBasePaise: Number(sum((l) => l.gross - l.discount)), payablePaise: Number(paid) },
            lines: lines.map((l) => ({
              name: l.v.product.name, weaverName: l.v.product.weaver!.name, colour: l.v.colour, size: l.v.size, stitching: l.stitching > 0n ? "Blouse stitching" : "", customColour: l.colour > 0n ? "Sample shade" : null, quantity: l.quantity,
              unitBasePaise: Number(l.v.pricePaise), stitchingPaise: Number(l.stitching), colourPaise: Number(l.colour), totalPaise: Number(l.gross), discountPaise: Number(l.discount), pointsPaise: 0, couponPaise: Number(l.coupon), paidPaise: Number(l.paid), taxPaise: Number(l.tax),
            })),
          },
        },
      });

      // A cancellation is refunded the next day, a return later. One too recent to have finished still waits.
      const back = lines.flatMap((l, i) => (l.paid > 0n && (l.cancelled || returned) ? [{ ...l, itemId: order.items[i].id }] : []));
      if (back.length > 0) {
        const done = new Date(at.getTime() + (returned ? 8 : 1) * 86_400_000);
        const finished = done < istDayStart(today);
        const amount = back.reduce((total, l) => total + l.paid, 0n);
        // Of the returns, some are declined and some approved and still being paid.
        const outcome = !finished ? "PENDING_REVIEW" : returned && number % 3 === 0 ? "DECLINED" : returned && number % 3 === 1 ? "PROCESSING" : "COMPLETED";
        await db.refundRequest.create({
          data: {
            orderId: order.id,
            businessKey: `sample:${number}`,
            status: outcome,
            reviewedAt: finished ? done : null,
            amountPaise: amount,
            reason: returned ? "Sample return" : "Sample cancellation",
            createdAt: at,
            lines: { create: back.map((l) => ({ orderItemId: l.itemId, unitOrdinals: Array.from({ length: l.quantity }, (_, i) => i + 1), moneyPaise: l.paid })) },
            ...(outcome === "COMPLETED" ? { attempts: { create: { reference: `${reference}-REFUND`, outcome: "SUCCESS", occurredAt: done } } } : {}),
          },
        });
      }
    }

    if (ago % 3 === 0) await ticket(ago, day, shoppers[ago % (ago > 30 ? SHOPPERS - 8 : SHOPPERS)].id);
  }
  // Each registered the day before their first order.
  for (const { id } of shoppers) {
    const first = await db.order.findFirst({ where: { customerId: id }, orderBy: { confirmedAt: "asc" }, select: { confirmedAt: true } });
    if (first?.confirmedAt) await db.customer.update({ where: { id }, data: { createdAt: new Date(first.confirmedAt.getTime() - 86_400_000) } });
  }
  await enquiries();
  await visits(today);
  console.log(`Sample data added: ${number} orders from ${shoppers.length} fictional shoppers over 60 days.`);
}

/** Visits for the 60 days: most only look, fewer reach the bag or checkout, and a few order. */
async function visits(today: string) {
  const steps = ["PRODUCT_VIEW", "CART", "CHECKOUT", "CONFIRMATION"] as const;
  const events: { eventKey: string; visitorId: string; step: (typeof steps)[number]; occurredAt: Date }[] = [];
  for (let ago = 60; ago >= 1; ago--) {
    const day = istDayStart(addDays(today, -ago)).getTime();
    const count = 10 + ((ago * 7) % 6);
    for (let n = 0; n < count; n++) {
      // Of every ten visits, one orders, one stops at checkout, two at the bag and the rest look.
      const depth = n % 10 === 0 ? (IDLE_DAYS.includes(ago) ? 3 : 4) : n % 10 === 1 ? 3 : n % 10 < 4 ? 2 : 1;
      const visitorId = crypto.randomUUID();
      const starts = day + 9 * 3_600_000 + n * 40 * 60_000;
      for (let i = 0; i < depth; i++) {
        events.push({ eventKey: `${VISIT}${ago}:${n}:${i}`, visitorId, step: steps[i], occurredAt: new Date(starts + i * 3 * 60_000) });
      }
    }
  }
  await db.funnelEvent.createMany({ data: events, skipDuplicates: true });
}

/** Support asked Finance to confirm a few payments. Needs a staff account to have asked. */
async function enquiries() {
  const asker = await db.staffUser.findFirst({ where: { kind: "HUMAN", roles: { some: { role: { code: { in: ["human_support", "access_admin"] } } } } }, select: { id: true } });
  if (!asker) return;
  const tickets = await db.ticket.findMany({ where: { customer: { email: { endsWith: DOMAIN } } }, orderBy: { createdAt: "desc" }, take: 4, select: { id: true, createdAt: true, customerId: true } });
  for (const [i, t] of tickets.entries()) {
    const order = await db.order.findFirst({ where: { customerId: t.customerId, confirmedAt: { lt: t.createdAt } }, orderBy: { confirmedAt: "desc" }, select: { id: true } });
    if (!order) continue;
    await db.paymentQuestion.create({
      data: {
        ticketId: t.id, orderId: order.id, question: "Sample: was this payment received?", askedById: asker.id, askedAt: t.createdAt,
        ...(i > 1 ? { confirmed: true, answeredById: asker.id, answeredAt: t.createdAt } : {}),
      },
    });
  }
}

/** Most are resolved within two days; every seventh waits, and one is reopened. */
async function ticket(ago: number, day: string, customerId: string) {
  const opened = new Date(istDayStart(day).getTime() + 11 * 3_600_000);
  const resolved = ago % 21 === 0 ? null : new Date(opened.getTime() + (ago % 2 === 0 ? 2 : 30) * 3_600_000);
  const past = resolved && resolved < new Date() ? resolved : null;
  const reopened = past && ago === 9 ? new Date(past.getTime() + 24 * 3_600_000) : null;
  const human = ago % 2 !== 0;
  const note = (sequence: number, body: string, createdAt: Date, authorKind: "SYSTEM" | "STAFF" | "AI_AGENT" = "SYSTEM") => ({ sequence, body, createdAt, kind: "STATUS_CHANGE" as const, authorKind });
  await db.ticket.create({
    data: {
      customerId,
      requestKey: `sample:${ago}`,
      subject: "Sample request",
      category: "DELIVERY",
      status: past && !reopened ? "RESOLVED" : "QUEUED",
      humanAssisted: human,
      interaction: reopened ? 2 : 1,
      createdAt: opened,
      resolvedAt: reopened ? null : past,
      messages: {
        create: [
          note(1, "Ticket received. Waiting for a support executive.", opened),
          ...(past ? [note(2, "Resolved · Sample answer.", past, human ? "STAFF" : "AI_AGENT")] : []),
          ...(reopened ? [note(3, "Reopened · returned to the human queue.", reopened)] : []),
        ],
      },
      ...(past && ago % 4 !== 0 ? { ratings: { create: { customerId, score: 3 + (ago % 3), createdAt: past } } } : {}),
    },
  });
}
