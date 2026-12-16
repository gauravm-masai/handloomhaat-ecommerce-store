import "server-only";
import { getDb } from "@/lib/db";

/** The random number that joins one browser's steps. It says nothing about who is browsing. */
export const VISITOR_COOKIE = "hh_visitor";
export const VISITOR_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type StoreStep = "PRODUCT_VIEW" | "CART" | "CHECKOUT" | "CONFIRMATION" | "STYLIST" | "TRY_ON";

/**
 * Writes one step. A repeated key is ignored, and a failure is only logged:
 * counting visits must never get in the way of shopping.
 */
export async function recordStep(visitorId: string, step: StoreStep, eventKey: string, now: Date = new Date()) {
  try {
    await getDb().funnelEvent.createMany({ data: [{ eventKey, visitorId, step, occurredAt: now }], skipDuplicates: true });
  } catch {
    console.error(`funnel step ${step} was not recorded`);
  }
}
