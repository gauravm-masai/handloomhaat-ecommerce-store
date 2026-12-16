// Cancellations and fulfilment for the sales report (PRD-08 J02). Pure, so they
// are tested without a database. Money is paise.

export const STAGES = [
  ["PLACED", "Placed"],
  ["PACKED", "Packed"],
  ["SHIPPED", "Shipped"],
  ["DELIVERED", "Delivered"],
  ["ORDER_CANCELLED", "Cancelled"],
] as const;
export type Stage = (typeof STAGES)[number][0];
export const STAGE_EVENTS: string[] = STAGES.slice(1).map(([type]) => type);

/** Where an order stood, from the shipping events recorded before the close. Without one it was still placed. */
export function stageAt(events: { type: string; occurredAt: Date }[], close: Date): Stage {
  const reached = events.filter((e) => e.occurredAt < close && STAGE_EVENTS.includes(e.type));
  // The furthest step wins: two steps can carry the same instant.
  return STAGES.findLast(([type]) => reached.some((e) => e.type === type))?.[0] ?? "PLACED";
}

export type CancelledLine = { orderId: string; paise: number; wholeOrder: boolean };

/** Each order counts once however many of its lines were cancelled; a part-cancelled one is not a cancelled order. */
export function cancellations(lines: CancelledLine[]) {
  const orders = new Map(lines.map((l) => [l.orderId, l.wholeOrder]));
  const whole = [...orders.values()].filter(Boolean).length;
  return { orders: orders.size, whole, part: orders.size - whole, paise: lines.reduce((sum, l) => sum + l.paise, 0) };
}
