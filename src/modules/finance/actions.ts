"use server";

// The browser names a request and says what was typed. Who is acting comes from the session.
import { revalidatePath } from "next/cache";
import { AccessDenied } from "@/modules/access/guard";
import { requireStaff } from "@/modules/staff-auth/session";
import { answerRefundQuestion, approveRefund, askRefundQuestion, declineRefund, recordPayoutResult, type DecisionOutcome } from "./decide";
import { saveFinanceSettings } from "./settings";

async function run(work: (actorId: string) => Promise<DecisionOutcome>): Promise<DecisionOutcome | { ok: false; problem: "server" }> {
  const staff = await requireStaff();
  try {
    const result = await work(staff.id);
    // A refusal also means the page is out of date, so it is read again either way.
    revalidatePath("/internal/finance", "layout");
    revalidatePath("/internal/support", "layout");
    revalidatePath("/account/orders", "layout");
    return result;
  } catch (error) {
    if (error instanceof AccessDenied) return { ok: false, problem: "denied" };
    console.error("finance action failed", error);
    return { ok: false, problem: "server" };
  }
}

export async function saveFinanceSettingsAction(next: unknown, seen: unknown) {
  const staff = await requireStaff();
  try {
    const result = await saveFinanceSettings(staff.id, next, seen);
    revalidatePath("/internal/finance/settings");
    return result;
  } catch (error) {
    if (error instanceof AccessDenied) return { ok: false as const, problem: "denied" as const };
    console.error("financial settings failed", error);
    return { ok: false as const, problem: "server" as const };
  }
}

export async function approveRefundAction(refundId: string, input: unknown) {
  return run((actor) => approveRefund(actor, String(refundId), input));
}
export async function declineRefundAction(refundId: string, input: unknown) {
  return run((actor) => declineRefund(actor, String(refundId), input));
}
export async function askRefundQuestionAction(refundId: string, input: unknown) {
  return run((actor) => askRefundQuestion(actor, String(refundId), input));
}
export async function payoutResultAction(refundId: string, input: unknown) {
  return run((actor) => recordPayoutResult(actor, String(refundId), input));
}
export async function answerRefundQuestionAction(questionId: string, input: unknown) {
  return run((actor) => answerRefundQuestion(actor, String(questionId), input));
}
