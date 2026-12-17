// A database client for browser tests, which run outside the app and so cannot
// import the server-only client in src/lib/db.ts.
import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";

if (existsSync(".env")) process.loadEnvFile(".env");

let client: PrismaClient | undefined;
export function testDb(): PrismaClient {
  client ??= new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  return client;
}

/** Removes a test shopper and everything they bought. Orders are protected from deletion, so they go first, in order. */
export async function purgeShopper(db: PrismaClient, customerId: string) {
  // Support: tickets, their messages, files and ratings, then chats and the allowance.
  const tickets = (await db.ticket.findMany({ where: { customerId }, select: { id: true } })).map((t) => t.id);
  await db.supportRating.deleteMany({ where: { ticketId: { in: tickets } } });
  await db.ticketAttachment.deleteMany({ where: { ticketId: { in: tickets } } });
  await db.paymentQuestion.deleteMany({ where: { ticketId: { in: tickets } } });
  await db.ticketMessage.deleteMany({ where: { ticketId: { in: tickets } } });
  await db.ticket.deleteMany({ where: { customerId } });
  const chats = (await db.chatConversation.findMany({ where: { customerId }, select: { id: true } })).map((c) => c.id);
  await db.chatMessage.deleteMany({ where: { conversationId: { in: chats } } });
  await db.chatConversation.deleteMany({ where: { customerId } });
  await db.aiUsage.deleteMany({ where: { customerId } });
  const customer = await db.customer.findUnique({ where: { id: customerId }, select: { email: true } });
  const orders = (await db.order.findMany({ where: { customerId }, select: { id: true } })).map((o) => o.id);
  await db.orderEvent.deleteMany({ where: { orderId: { in: orders } } });
  await db.invoice.deleteMany({ where: { orderId: { in: orders } } });
  const items = (await db.orderItem.findMany({ where: { orderId: { in: orders } }, select: { id: true } })).map((i) => i.id);
  // Exchanges make orders of their own, linked to the returns of the first.
  const returns = (await db.returnRequest.findMany({ where: { orderItemId: { in: items } }, select: { id: true } })).map((r) => r.id);
  await db.exchangeLink.deleteMany({ where: { returnRequestId: { in: returns } } });
  await db.returnEvidence.deleteMany({ where: { returnRequestId: { in: returns } } });
  await db.refundLine.deleteMany({ where: { orderItemId: { in: items } } });
  await db.refundAttempt.deleteMany({ where: { refundRequest: { orderId: { in: orders } } } });
  await db.refundQuestion.deleteMany({ where: { refundRequest: { orderId: { in: orders } } } });
  await db.refundRequest.deleteMany({ where: { orderId: { in: orders } } });
  await db.returnRequest.deleteMany({ where: { id: { in: returns } } });
  // Rewards and reviews: reviews, offer uses, then the points and coupon ledgers (a spend points at the lot it spent), then the membership.
  await db.review.deleteMany({ where: { customerId } });
  await db.offerRedemption.deleteMany({ where: { customerId } });
  const membership = await db.membership.findUnique({ where: { customerId }, select: { id: true } });
  if (membership) {
    const coupons = (await db.giftCoupon.findMany({ where: { membershipId: membership.id }, select: { id: true } })).map((c) => c.id);
    await db.couponEntry.deleteMany({ where: { giftCouponId: { in: coupons } } });
    await db.giftCoupon.deleteMany({ where: { membershipId: membership.id } });
    await db.pointsEntry.deleteMany({ where: { membershipId: membership.id, sourceLotId: { not: null } } });
    await db.pointsEntry.deleteMany({ where: { membershipId: membership.id } });
    await db.membership.delete({ where: { id: membership.id } });
  }
  await db.earningEntry.deleteMany({ where: { orderItemId: { in: items } } });
  await db.productionJob.deleteMany({ where: { orderItemId: { in: items } } });
  await db.orderItem.deleteMany({ where: { orderId: { in: orders } } });
  await db.order.deleteMany({ where: { customerId } });
  const attempts = (await db.checkoutAttempt.findMany({ where: { customerId }, select: { id: true } })).map((a) => a.id);
  await db.paymentAttempt.deleteMany({ where: { checkoutAttemptId: { in: attempts } } });
  await db.checkoutAttempt.deleteMany({ where: { customerId } });
  await db.address.deleteMany({ where: { customerId } });
  await db.cartLine.deleteMany({ where: { customerId } });
  await db.measurementProfile.deleteMany({ where: { customerId } });
  await db.wishlistItem.deleteMany({ where: { customerId } });
  if (customer) await db.mailMessage.deleteMany({ where: { recipient: customer.email } });
}
