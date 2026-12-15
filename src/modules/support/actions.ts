"use server";

import { revalidatePath } from "next/cache";
import { getShopperId } from "@/lib/session";
import { rateTicket, reopenTicket, replyToTicket, type TicketChange } from "./tickets";

// The browser names a ticket and says what to do. Whose ticket it is, and whether
// it is in a state that allows the change, is decided on the server.
type Result = TicketChange | { kind: "signin" };

async function run(fn: (customerId: string) => Promise<TicketChange>): Promise<Result> {
  const customerId = await getShopperId();
  if (!customerId) return { kind: "signin" };
  const result = await fn(customerId);
  if (result.kind === "ok") revalidatePath("/help");
  return result;
}

export async function replyAction(ticketId: string, text: unknown): Promise<Result> {
  return run((c) => replyToTicket(c, ticketId, text));
}
export async function reopenAction(ticketId: string): Promise<Result> {
  return run((c) => reopenTicket(c, ticketId));
}
export async function rateAction(ticketId: string, score: unknown): Promise<Result> {
  return run((c) => rateTicket(c, ticketId, score));
}
