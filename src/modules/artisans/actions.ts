"use server";

// The browser sends only what was typed. Who is acting comes from the session.
import { revalidatePath } from "next/cache";
import { AccessDenied } from "@/modules/access/guard";
import { requireStaff } from "@/modules/staff-auth/session";
import { markReady, saveJobResponse, type JobScope, type ReadyResult, type RespondResult } from "./jobs";
import { setProductMaker, type LinkProductResult } from "./links";
import type { ProfileDraft } from "./profile-rules";
import { getProfile, saveProfile, type Profile, type SaveProfileResult } from "./profile";
import type { NewMakerInput } from "./rules";
import { createMaker, type CreateMakerResult } from "./service";

type Refused = { ok: false; problem: "denied" | "server" };

async function run<T extends { ok: boolean }>(work: (actorId: string) => Promise<T>, changes = true): Promise<T | Refused> {
  const staff = await requireStaff();
  try {
    const result = await work(staff.id);
    // The public weaver pages, product pages, stories and staff lists all read makers.
    if (changes && result.ok) revalidatePath("/", "layout");
    return result;
  } catch (error) {
    if (error instanceof AccessDenied) return { ok: false, problem: "denied" };
    console.error(`artisan action failed (${error instanceof Error ? error.name : "unknown"})`);
    return { ok: false, problem: "server" };
  }
}

export async function createMakerAction(input: NewMakerInput): Promise<CreateMakerResult | Refused> {
  return run((actor) => createMaker(actor, input));
}
export async function respondToJobAction(scope: JobScope, jobId: string, text: string, previous: string): Promise<RespondResult | Refused> {
  return run((actor) => saveJobResponse(actor, scope === "all" ? "all" : "own", String(jobId), String(text), String(previous)));
}
export async function markReadyAction(scope: JobScope, jobId: string): Promise<ReadyResult | Refused> {
  return run((actor) => markReady(actor, scope === "all" ? "all" : "own", String(jobId)));
}
export async function linkProductAction(productId: string, version: number, makerId: string): Promise<LinkProductResult | Refused> {
  return run((actor) => setProductMaker(actor, String(productId), Number(version), String(makerId)));
}
export async function saveProfileAction(weaverId: string, version: number, draft: ProfileDraft): Promise<SaveProfileResult | Refused> {
  return run((actor) => saveProfile(actor, String(weaverId), Number(version), draft));
}
/** What is saved now, after someone else's change. */
export async function loadProfileAction(weaverId: string): Promise<{ ok: true; profile: Profile } | { ok: false; problem: "missing" } | Refused> {
  return run(async (actor) => {
    const profile = await getProfile(actor, String(weaverId));
    return profile ? ({ ok: true, profile } as const) : ({ ok: false, problem: "missing" } as const);
  }, false);
}
