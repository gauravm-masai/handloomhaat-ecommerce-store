// The shipping rules as plain functions, so they can be tested without a database.
// Shipping state moves only forward: placed, packed, shipped, delivered.
import { istDate } from "@/modules/auth/rules";

/** Packing, packed, shipped and delivered each follow the last by one minute. */
export const STEP_MS = 60_000;
/** How long after confirmation (or after the last made-to-order piece is ready) packing starts. A setting. */
export const DEFAULT_PACKING_WAIT_MINUTES = 10;

/** The timing an order was bought under. An order placed before these were recorded keeps the standard ones. */
export function orderTerms(snapshot: unknown): { packingWaitMs: number; shippingStepMs: number } {
  const s = (snapshot ?? {}) as { packingWaitMs?: unknown; shippingStepMs?: unknown };
  const or = (v: unknown, fallback: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : fallback);
  return { packingWaitMs: or(s.packingWaitMs, DEFAULT_PACKING_WAIT_MINUTES * 60_000), shippingStepMs: or(s.shippingStepMs, STEP_MS) };
}

export const DEFAULT_END_OF_DAY = "23:59";

/** Only a mixed order waits, so its ready piece can be cancelled. An all-custom order starts at once. */
export const startWaitMs = (mixed: boolean, waitMs: number) => (mixed ? waitMs : 0);

/**
 * When a ready order whose start never happened is started anyway: 23:59 IST on
 * the day the last piece was ready, but never inside a mixed order's wait.
 */
export function recoveryStartAt(lastReadyAt: Date, waitMs: number, time: string = DEFAULT_END_OF_DAY): Date {
  const endOfDay = new Date(`${istDate(lastReadyAt)}T${time}:00+05:30`);
  return new Date(Math.max(endOfDay.getTime(), lastReadyAt.getTime() + waitMs));
}

export type ShippingStatus = "PLACED" | "PACKED" | "SHIPPED" | "DELIVERED" | "CANCELLED";

/** What the shopper sees. PACKING is the minute between the wait ending and the parcel being packed. */
export type Stage = "PLACED" | "BEING_MADE" | "READY" | "PACKING" | "PACKED" | "SHIPPED" | "DELIVERED" | "CANCELLED";

export type OrderFacts = {
  status: ShippingStatus;
  packingStarted: boolean;
  /** The state of each made-to-order job. Empty for an order of ready pieces. */
  jobs: ("ASSIGNED" | "READY")[];
};

export function stageOf(o: OrderFacts): Stage {
  if (o.status !== "PLACED") return o.status;
  if (o.packingStarted) return "PACKING";
  if (o.jobs.includes("ASSIGNED")) return "BEING_MADE";
  return o.jobs.length > 0 ? "READY" : "PLACED";
}

export type NextStep = { kind: "PACKING_STARTED" | "PACKED" | "SHIPPED" | "DELIVERED"; status: ShippingStatus };

/** The one step that follows the current state, or null when the order is finished. */
export function nextStep(o: Pick<OrderFacts, "status" | "packingStarted">): NextStep | null {
  if (o.status === "PLACED") return o.packingStarted ? { kind: "PACKED", status: "PACKED" } : { kind: "PACKING_STARTED", status: "PLACED" };
  if (o.status === "PACKED") return { kind: "SHIPPED", status: "SHIPPED" };
  if (o.status === "SHIPPED") return { kind: "DELIVERED", status: "DELIVERED" };
  return null;
}

export type CancelBlock = "CUSTOMISED" | "PACKING" | "CANCELLED";

/**
 * Whether a line can still be cancelled. Only a ready piece, only before packing
 * starts. Packing has started once its start is on record, or once its due time
 * has passed, even if the timer has not yet recorded it.
 */
export function cancelBlock(
  order: { status: ShippingStatus; packingStarted: boolean; nextDueAt: Date | null },
  line: { customised: boolean; quantity: number; cancelledQuantity: number },
  now: Date,
): CancelBlock | null {
  if (line.cancelledQuantity >= line.quantity) return "CANCELLED";
  if (line.customised) return "CUSTOMISED";
  if (order.status !== "PLACED" || order.packingStarted) return "PACKING";
  if (order.nextDueAt && order.nextDueAt.getTime() <= now.getTime()) return "PACKING";
  return null;
}
