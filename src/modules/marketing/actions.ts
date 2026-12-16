"use server";

// The browser sends only what was typed or ticked. Who is acting comes from the session.
import { revalidatePath } from "next/cache";
import { AccessDenied } from "@/modules/access/guard";
import { requireStaff } from "@/modules/staff-auth/session";
import { createCampaign, stopCampaign } from "./campaigns";
import { publishContent, saveDraft, withdrawContent } from "./content";
import { adjustPoints, memberStatement, runGiftWork, saveMemberAccess, type AccessChange } from "./members";
import { saveOffer, testCheckout, type TestInput } from "./offers";
import { saveRules } from "./program";

type Refused = { ok: false; problem: "denied" | "server" };

async function run<T>(work: (actorId: string) => Promise<T>, { changes = true } = {}): Promise<T | Refused> {
  const staff = await requireStaff();
  try {
    const result = await work(staff.id);
    // Store pages read offers, campaigns, content and member rules.
    if (changes) revalidatePath("/", "layout");
    return result;
  } catch (error) {
    if (error instanceof AccessDenied) return { ok: false, problem: "denied" };
    console.error(`marketing action failed (${error instanceof Error ? error.name : "unknown"})`);
    return { ok: false, problem: "server" };
  }
}

export async function createCampaignAction(input: unknown) {
  return run((actor) => createCampaign(actor, input));
}
export async function stopCampaignAction(id: string, remove: boolean) {
  return run((actor) => stopCampaign(actor, String(id), remove === true));
}
export async function saveDraftAction(key: string | null, token: string, input: unknown) {
  return run((actor) => saveDraft(actor, key, String(token), input));
}
export async function publishContentAction(key: string | null, token: string, input: unknown) {
  return run((actor) => publishContent(actor, key, String(token), input));
}
export async function withdrawContentAction(key: string, token: string) {
  return run((actor) => withdrawContent(actor, String(key), String(token)));
}
export async function saveOfferAction(offerId: string | null, version: number, input: unknown) {
  return run((actor) => saveOffer(actor, offerId, Number(version), input));
}
export async function testCheckoutAction(input: TestInput) {
  return run((actor) => testCheckout(actor, input), { changes: false });
}
export async function memberStatementAction(membershipId: string) {
  return run((actor) => memberStatement(actor, String(membershipId)), { changes: false });
}
export async function adjustPointsAction(input: unknown) {
  return run((actor) => adjustPoints(actor, input));
}
export async function runGiftWorkAction() {
  return run((actor) => runGiftWork(actor));
}
export async function saveMemberAccessAction(input: { collections: AccessChange; products: AccessChange }) {
  return run((actor) => saveMemberAccess(actor, input));
}
export async function saveRulesAction(input: unknown, seen: unknown, summary: string) {
  return run((actor) => saveRules(actor, input, seen, summary));
}
