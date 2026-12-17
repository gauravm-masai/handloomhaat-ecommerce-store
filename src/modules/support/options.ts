import "server-only";
import { getDb } from "@/lib/db";
import type { Stage } from "@/modules/fulfilment/rules";
import { listOrders } from "@/modules/orders/service";

export type SupportOrder = { id: string; number: string; /** The order date, such as "12 December 2026". */ placed: string; stage: Stage; lines: { id: string; name: string }[] };

/** The shopper's own orders and their lines, for choosing what a question is about. */
export async function getSupportOrders(customerId: string): Promise<SupportOrder[]> {
  const orders = await listOrders(customerId);
  const items = await getDb().orderItem.findMany({ where: { orderId: { in: orders.map((o) => o.id) }, order: { customerId } }, orderBy: { lineNumber: "asc" }, select: { id: true, orderId: true, productName: true } });
  return orders.map((o) => ({ id: o.id, number: o.number, placed: o.placedLabel, stage: o.stage, lines: items.filter((i) => i.orderId === o.id).map((i) => ({ id: i.id, name: i.productName })) }));
}
