"use server";

// The browser sends only what was typed or ticked. Who is acting comes from the session.
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/modules/staff-auth/session";
import { AccessDenied } from "./guard";
import { retireRole, saveRole } from "./roles";
import { createStaff, resendSetPasswordLink, setStaffRoles, setStaffStatus, setStaffWeaver, updateStaff } from "./staff";

export type Failed = { ok: false; problem: "denied" | "server" };

async function run<T>(work: (actorId: string) => Promise<T>): Promise<T | Failed> {
  const staff = await requireStaff();
  try {
    const result = await work(staff.id);
    revalidatePath("/internal/access", "layout");
    return result;
  } catch (error) {
    if (error instanceof AccessDenied) return { ok: false, problem: "denied" };
    console.error(`access action failed (${error instanceof Error ? error.name : "unknown"})`);
    return { ok: false, problem: "server" };
  }
}

export async function createStaffAction(details: { name: string; email: string }) {
  return run((actor) => createStaff(actor, details));
}
export async function updateStaffAction(staffId: string, details: { name: string; email: string }) {
  return run((actor) => updateStaff(actor, String(staffId), details));
}
export async function setStaffStatusAction(staffId: string, status: "ACTIVE" | "DEACTIVATED") {
  return run((actor) => setStaffStatus(actor, String(staffId), status === "ACTIVE" ? "ACTIVE" : "DEACTIVATED"));
}
export async function sendLinkAction(staffId: string) {
  return run((actor) => resendSetPasswordLink(actor, String(staffId)));
}
export async function setStaffRolesAction(staffId: string, roleIds: string[]) {
  return run((actor) => setStaffRoles(actor, String(staffId), roleIds));
}
export async function setStaffWeaverAction(staffId: string, weaverId: string | null) {
  return run((actor) => setStaffWeaver(actor, String(staffId), weaverId));
}
export async function saveRoleAction(roleId: string | null, input: { name: string; permissions: string[] }) {
  return run((actor) => saveRole(actor, roleId, input));
}
export async function retireRoleAction(roleId: string, input: { replacementId: string | null; affected: string[] }) {
  return run((actor) => retireRole(actor, String(roleId), input));
}
