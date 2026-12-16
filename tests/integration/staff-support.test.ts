// The Human Support queue against the development database: who may see it, two
// executives claiming at once, private notes, the single message for an
// information request, and reopening. It makes its own people and removes them.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { claimTicket, getStaffTicket, listQueue, readStaffAttachment, writeOnTicket } from "@/modules/support/staff";
import { createTicket, listTickets, reopenTicket, replyToTicket } from "@/modules/support/tickets";
import { purgeShopper } from "../support/db";
import { purgeStaff } from "../support/staff";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const marker = `staffsupport${Date.now()}`;
const customerEmail = `asha.${marker}@support-test.invalid`;
let customer = "";
let first = "";
let second = "";
let outsider = "";
let general = "";
let urgent = "";

async function staff(name: string, roleCode: string) {
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name, email: `${name}.${marker}@staff-test.invalid`, emailVerified: true, roles: { create: { roleId: role.id } } }, select: { id: true } });
  return user.id;
}

async function ticket(topic: string, text: string) {
  const made = await createTicket(customer, { requestKey: `${marker}-${topic}`, topic, text }, null);
  if (made.kind !== "created") throw new Error(made.kind);
  return made.ticketId;
}

beforeAll(async () => {
  customer = (await db.customer.create({ data: { email: customerEmail, name: `Asha ${marker}`, birthDate: new Date("1990-01-01") }, select: { id: true } })).id;
  [first, second, outsider] = await Promise.all([staff("nila", "human_support"), staff("ravi", "human_support"), staff("meera", "catalog_manager")]);
  general = await ticket("GENERAL", "How should I store a silk saree?");
  urgent = await ticket("PAYMENT", "I was charged twice.");
});

afterAll(async () => {
  await db.mailMessage.deleteMany({ where: { recipient: customerEmail } });
  await purgeShopper(db, customer);
  await db.customer.deleteMany({ where: { id: customer } });
  await purgeStaff(db, marker);
  await db.$disconnect();
});

describe("the human support queue", () => {
  it("refuses a role without the permission, for every read and change", async () => {
    await expect(listQueue(outsider, {})).rejects.toBeInstanceOf(AccessDenied);
    await expect(getStaffTicket(outsider, general)).rejects.toBeInstanceOf(AccessDenied);
    await expect(claimTicket(outsider, general)).rejects.toBeInstanceOf(AccessDenied);
    await expect(writeOnTicket(outsider, general, { mode: "note", text: "x" })).rejects.toBeInstanceOf(AccessDenied);
    await expect(readStaffAttachment(outsider, general)).rejects.toBeInstanceOf(AccessDenied);
    expect(await db.ticket.findUnique({ where: { id: general }, select: { ownerId: true } })).toEqual({ ownerId: null });
  });

  it("lists the high priority case first, even though it is newer, and finds one by its number", async () => {
    const queue = await listQueue(first, { search: marker });
    expect(queue.rows.map((r) => r.id)).toEqual([urgent, general]);
    expect(queue.rows[0].priority).toBe("HIGH");
    const byCode = await listQueue(first, { search: queue.rows[1].code });
    expect(byCode.rows.map((r) => r.id)).toEqual([general]);
    expect((await getStaffTicket(first, urgent))?.reason).toBe("Payment complaint");
    expect(await getStaffTicket(first, "not-an-id")).toBeNull();
  });

  it("gives a ticket to exactly one of two executives claiming at once", async () => {
    const results = await Promise.all([claimTicket(first, general), claimTicket(second, general)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ problem: "taken" });
    const owner = (await db.ticket.findUniqueOrThrow({ where: { id: general } })).ownerId!;
    const other = owner === first ? second : first;
    expect(await writeOnTicket(other, general, { mode: "reply", text: "Hello" })).toEqual({ ok: false, problem: "not_owner" });
  });

  it("keeps a private note from the customer and sends one message for an information request", async () => {
    await claimTicket(first, urgent);
    expect(await writeOnTicket(first, urgent, { mode: "note", text: "Check the second debit" })).toEqual({ ok: true });
    expect(await writeOnTicket(first, urgent, { mode: "request", text: "Which date was the second debit?" })).toEqual({ ok: true });
    expect(await writeOnTicket(first, urgent, { mode: "request", text: "Which date was the second debit?" })).toEqual({ ok: true });

    const mine = (await listTickets(customer)).find((t) => t.id === urgent)!;
    expect(mine.status).toBe("WAITING_CUSTOMER");
    expect(mine.messages.map((m) => m.body)).not.toContain("Check the second debit");
    expect(mine.messages.filter((m) => m.body === "Which date was the second debit?")).toHaveLength(1);
    expect(await db.mailMessage.count({ where: { recipient: customerEmail, template: "ticket-information" } })).toBe(1);
    expect((await getStaffTicket(first, urgent))?.entries.map((m) => m.body)).toContain("Check the second debit");

    await replyToTicket(customer, urgent, "On the 14th");
    expect((await db.ticket.findUniqueOrThrow({ where: { id: urgent } })).status).toBe("IN_PROGRESS");
  });

  it("returns a reopened ticket to the queue with no owner, and writes nothing on a finished one", async () => {
    // Resolving is the next component, so the state is set directly here.
    await db.ticket.update({ where: { id: urgent }, data: { status: "RESOLVED", resolvedAt: new Date() } });
    expect(await writeOnTicket(first, urgent, { mode: "reply", text: "Late" })).toEqual({ ok: false, problem: "closed" });
    expect(await claimTicket(second, urgent)).toEqual({ ok: false, problem: "closed" });
    await reopenTicket(customer, urgent);
    expect(await db.ticket.findUniqueOrThrow({ where: { id: urgent }, select: { status: true, ownerId: true } })).toEqual({ status: "QUEUED", ownerId: null });
    expect(await claimTicket(second, urgent)).toEqual({ ok: true });
  });
});
