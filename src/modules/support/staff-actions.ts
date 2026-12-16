"use server";

// The browser names a ticket and says what was typed. Who is acting comes from the session.
import { revalidatePath } from "next/cache";
import { AccessDenied } from "@/modules/access/guard";
import { requireStaff } from "@/modules/staff-auth/session";
import { claimTicket, writeOnTicket, type StaffChange } from "./staff";

type Result = StaffChange | { ok: false; problem: "server" };

async function run(work: (actorId: string) => Promise<StaffChange>): Promise<Result> {
  const staff = await requireStaff();
  try {
    const result = await work(staff.id);
    // A refusal also means the page is out of date, so it is read again either way.
    revalidatePath("/internal/support", "layout");
    revalidatePath("/help");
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
