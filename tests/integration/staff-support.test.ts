// The Human Support queue against the development database: who may see it, two
// executives claiming at once, private notes, the single message for an
// information request, and reopening. It makes its own people and removes them.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { getStaffOrder, listStaffOrders, listStaffReturns, readReturnPhoto } from "@/modules/support/orders";
import { openCommitments, resolveTicket } from "@/modules/support/resolve";
import { getOperationalSettings, saveOperationalSettings } from "@/modules/support/settings";
import { claimTicket, getStaffTicket, listQueue, readStaffAttachment, writeOnTicket } from "@/modules/support/staff";
import { createTicket, listTickets, rateTicket, reopenTicket, replyToTicket } from "@/modules/support/tickets";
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

  it("shows orders, returns and return photos only to a role that may view all orders", async () => {
    await expect(listStaffOrders(outsider, {})).rejects.toBeInstanceOf(AccessDenied);
    await expect(getStaffOrder(outsider, general)).rejects.toBeInstanceOf(AccessDenied);
    await expect(listStaffReturns(outsider, {})).rejects.toBeInstanceOf(AccessDenied);
    await expect(readReturnPhoto(outsider, general)).rejects.toBeInstanceOf(AccessDenied);
    expect((await listStaffOrders(first, { search: marker })).rows).toEqual([]);
    expect(await getStaffOrder(first, "not-an-id")).toBeNull();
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

describe("resolving a ticket", () => {
  const rounds = () => db.supportRating.findMany({ where: { ticketId: general }, orderBy: { interaction: "asc" }, select: { interaction: true, score: true } });
  const told = () => db.mailMessage.count({ where: { recipient: customerEmail, template: "ticket-resolved" } });

  it("needs the owner and a summary, and waits for information that was asked for", async () => {
    const owner = (await db.ticket.findUniqueOrThrow({ where: { id: general } })).ownerId!;
    const other = owner === first ? second : first;
    await expect(resolveTicket(outsider, general, { summary: "x" })).rejects.toBeInstanceOf(AccessDenied);
    expect(await resolveTicket(other, general, { summary: "Done" })).toEqual({ ok: false, problem: "not_owner" });
    expect(await resolveTicket(owner, general, { summary: "  " })).toEqual({ ok: false, problem: "empty" });
    await writeOnTicket(owner, general, { mode: "request", text: "Which saree is it?" });
    expect(await openCommitments(owner, general)).toEqual(["The customer has not sent the information you asked for."]);
    expect(await resolveTicket(owner, general, { summary: "Done" })).toEqual({ ok: false, problem: "blocked" });
    await replyToTicket(customer, general, "The blue one");
    expect(await openCommitments(owner, general)).toEqual([]);
  });

  it("tells the customer once, and takes one rating for each round", async () => {
    const owner = (await db.ticket.findUniqueOrThrow({ where: { id: general } })).ownerId!;
    expect(await resolveTicket(owner, general, { summary: "Store it folded in muslin." })).toEqual({ ok: true });
    expect(await resolveTicket(owner, general, { summary: "Store it folded in muslin." })).toEqual({ ok: true });
    expect(await told()).toBe(1);
    await rateTicket(customer, general, 2);
    await rateTicket(customer, general, 5);
    expect(await rounds()).toEqual([{ interaction: 1, score: 2 }]);

    await reopenTicket(customer, general);
    const again = (await listTickets(customer)).find((t) => t.id === general)!;
    expect(again).toMatchObject({ status: "QUEUED", rating: null });
    expect(again.messages.map((m) => m.body)).toContain("Resolved · Store it folded in muslin.");
    expect(await rateTicket(customer, general, 5)).toEqual({ kind: "unavailable" });

    await claimTicket(second, general);
    expect(await resolveTicket(second, general, { summary: "Sent the care guide." })).toEqual({ ok: true });
    await rateTicket(customer, general, 5);
    expect(await rounds()).toEqual([{ interaction: 1, score: 2 }, { interaction: 2, score: 5 }]);
    expect(await told()).toBe(2);
  });
});

describe("operational settings", () => {
  // The try-on limit is used here because nothing reads it yet, so other tests are not disturbed.
  const key = "ai.tryOnDailyLimit";

  it("are changed only by Human Support, checked, logged, and refused when stale", async () => {
    const stored = await db.setting.findUnique({ where: { key } });
    try {
      await expect(getOperationalSettings(outsider)).rejects.toBeInstanceOf(AccessDenied);
      const seen = await getOperationalSettings(first);
      await expect(saveOperationalSettings(outsider, seen, seen)).rejects.toBeInstanceOf(AccessDenied);
      expect(await saveOperationalSettings(first, { ...seen, tryOnDailyLimit: 101 }, seen)).toEqual({ ok: false, problem: "invalid", fields: ["tryOnDailyLimit"] });
      // A packing wait under ten minutes would cut the cancellation period short.
      expect(await saveOperationalSettings(first, { ...seen, packingWaitMinutes: 9 }, seen)).toMatchObject({ ok: false, problem: "invalid" });
      const wanted = Number(seen.tryOnDailyLimit) === 7 ? 8 : 7;
      expect(await saveOperationalSettings(first, { ...seen, tryOnDailyLimit: wanted, "tax.gstBps": 0 }, seen)).toEqual({ ok: true, changed: 1 });
      expect((await db.setting.findUniqueOrThrow({ where: { key } })).value).toBe(wanted);
      expect(await saveOperationalSettings(second, { ...seen, tryOnDailyLimit: 9 }, seen)).toEqual({ ok: false, problem: "changed" });
      const log = await db.auditLog.findFirstOrThrow({ where: { action: "settings.operational", actorId: first } });
      expect(JSON.stringify(log)).toContain(key);
    } finally {
      if (stored) await db.setting.update({ where: { key }, data: { value: stored.value as number, updatedById: stored.updatedById } });
      else await db.setting.deleteMany({ where: { key } });
    }
  });
});
