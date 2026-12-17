"use server";

// The browser names a ticket and says what was typed. Who is acting comes from the session.
import { revalidatePath } from "next/cache";
import { AccessDenied } from "@/modules/access/guard";
import { answerPaymentQuestion, askFinance, requestRefund } from "./finance";
import { resolveTicket } from "./resolve";
import { saveOperationalSettings } from "./settings";
import { decideReturn } from "@/modules/returns/review";
import { requireStaff } from "@/modules/staff-auth/session";
import { claimTicket, writeOnTicket } from "./staff";

type Refused = { ok: false; problem: "server" | "denied" };

async function run<T>(work: (actorId: string) => Promise<T>): Promise<T | Refused> {
  const staff = await requireStaff();
  try {
    const result = await work(staff.id);
    // A refusal also means the page is out of date, so it is read again either way.
    revalidatePath("/internal/support", "layout");
    revalidatePath("/help");
    revalidatePath("/account/returns");
    revalidatePath("/internal/finance", "layout");
    revalidatePath("/account/orders", "layout");
    return result;
  } catch (error) {
    if (error instanceof AccessDenied) return { ok: false, problem: "denied" };
    console.error(`support action failed (${error instanceof Error ? error.name : "unknown"})`);
    return { ok: false, problem: "server" };
  }
}

export async function claimTicketAction(ticketId: string) {
  return run((actor) => claimTicket(actor, String(ticketId)));
}
export async function writeOnTicketAction(ticketId: string, input: unknown) {
  return run((actor) => writeOnTicket(actor, String(ticketId), input));
}
export async function decideReturnAction(returnId: string, input: unknown) {
  return run((actor) => decideReturn(actor, String(returnId), input));
}
export async function askFinanceAction(ticketId: string, input: unknown) {
  return run((actor) => askFinance(actor, String(ticketId), input));
}
export async function requestRefundAction(ticketId: string, input: unknown) {
  return run((actor) => requestRefund(actor, String(ticketId), input));
}
export async function answerPaymentQuestionAction(questionId: string, input: unknown) {
  return run((actor) => answerPaymentQuestion(actor, String(questionId), input));
}
export async function resolveTicketAction(ticketId: string, input: unknown) {
  return run((actor) => resolveTicket(actor, String(ticketId), input));
}
export async function saveSettingsAction(next: unknown, seen: unknown) {
  return run((actor) => saveOperationalSettings(actor, next, seen));
}
