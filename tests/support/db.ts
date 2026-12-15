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
  const customer = await db.customer.findUnique({ where: { id: customerId }, select: { email: true } });
  const orders = (await db.order.findMany({ where: { customerId }, select: { id: true } })).map((o) => o.id);
  await db.orderEvent.deleteMany({ where: { orderId: { in: orders } } });
  await db.invoice.deleteMany({ where: { orderId: { in: orders } } });
  await db.orderItem.deleteMany({ where: { orderId: { in: orders } } });
  await db.order.deleteMany({ where: { customerId } });
  const attempts = (await db.checkoutAttempt.findMany({ where: { customerId }, select: { id: true } })).map((a) => a.id);
  await db.paymentAttempt.deleteMany({ where: { checkoutAttemptId: { in: attempts } } });
  await db.checkoutAttempt.deleteMany({ where: { customerId } });
  await db.address.deleteMany({ where: { customerId } });
  await db.cartLine.deleteMany({ where: { customerId } });
  if (customer) await db.mailMessage.deleteMany({ where: { recipient: customer.email } });
}
