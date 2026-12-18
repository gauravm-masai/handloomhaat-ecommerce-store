// The Mail Outbox: only its own account reads simulated mail, and it can sign in and do nothing else.
// Uses fictional accounts and messages, and removes them.
import { existsSync } from "node:fs";
import { hashPassword } from "better-auth/crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied, assertPermission } from "@/modules/access/guard";
import { createOutbox, seedRoles } from "@/modules/access/setup";
import { listMail } from "@/modules/mail/outbox";
import { signInStaff } from "@/modules/staff-auth/service";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const marker = `mailbox${Date.now()}`;
const outboxEmail = `outbox.${marker}@staff-test.invalid`;
const humanEmail = `human.${marker}@staff-test.invalid`;
const recipient = `shopper.${marker}@example.invalid`;
const PASSWORD = "Weave-Silk-2026-Outbox";
const headers = () => new Headers({ "user-agent": "vitest" });
let outboxId = "";
let humanId = "";

beforeAll(async () => {
  await seedRoles(db);
  expect(await createOutbox(db, { email: outboxEmail, passwordHash: await hashPassword(PASSWORD) })).toBe("created");
  outboxId = (await db.staffUser.findUniqueOrThrow({ where: { email: outboxEmail }, select: { id: true } })).id;

  // A human holding mail.read through a fixture role, to prove the kind is checked, not just the grant.
  const role = await db.role.create({ data: { code: `custom_${marker}`, name: `Fixture reader ${marker}` }, select: { id: true } });
  const grant = await db.permission.findUniqueOrThrow({ where: { code: "mail.read" } });
  await db.rolePermission.create({ data: { roleId: role.id, permissionId: grant.id } });
  humanId = (await db.staffUser.create({ data: { name: "Fixture Human", email: humanEmail }, select: { id: true } })).id;
  await db.staffRole.create({ data: { staffUserId: humanId, roleId: role.id } });

  await db.mailMessage.createMany({
    data: Array.from({ length: 22 }, (_, i) => ({ eventKey: `${marker}:${i}`, recipient, template: "order-confirmation", subject: `Order ${i + 1} confirmed`, body: `Body ${i + 1}` })),
  });
});

afterAll(async () => {
  await purgeStaff(db, marker);
  await db.$disconnect();
});

describe("Mail Outbox account", () => {
  it("is created once and left unchanged on a second run", async () => {
    expect(await createOutbox(db, { email: outboxEmail, passwordHash: "ignored" })).toBe("exists");
    const roles = await db.staffRole.findMany({ where: { staffUserId: outboxId }, select: { role: { select: { code: true } } } });
    expect(roles.map((r) => r.role.code)).toEqual(["mail_outbox"]);
  });

  it("refuses an email that belongs to another kind of account", async () => {
    await expect(createOutbox(db, { email: humanEmail, passwordHash: "x" })).rejects.toThrow(/another staff account/);
  });

  it("signs in with its password and not with a wrong one", async () => {
    expect((await signInStaff({ email: outboxEmail, password: PASSWORD }, headers())).ok).toBe(true);
    expect((await signInStaff({ email: outboxEmail, password: "wrong-password-123" }, headers())).ok).toBe(false);
  });

  it("can do nothing else: every other staff permission check refuses it", async () => {
    for (const code of ["access.staff.manage", "order.all.view", "refund.process", "catalog.view"]) {
      await expect(assertPermission(outboxId, code), code).rejects.toBeInstanceOf(AccessDenied);
    }
  });
});

describe("reading the outbox", () => {
  it("finds messages by recipient, twenty to a page, with the body", async () => {
    const first = await listMail(outboxId, { search: recipient, page: "1" });
    expect(first.total).toBe(22);
    expect(first.pages).toBe(2);
    expect(first.rows).toHaveLength(20);
    expect(first.rows[0].body).toMatch(/^Body \d+$/);
    const second = await listMail(outboxId, { search: recipient, page: "2" });
    expect(second.rows).toHaveLength(2);
  });


  it("lists the newest message first", async () => {
    await db.mailMessage.create({ data: { eventKey: `${marker}:newest`, recipient, template: "order-confirmation", subject: "Newest", body: "Newest body" } });
    expect((await listMail(outboxId, { search: recipient, page: "1" })).rows[0].subject).toBe("Newest");
  });

  it("shows an empty result for a search with no match, and clamps a page past the end", async () => {
    expect((await listMail(outboxId, { search: `nobody-${marker}`, page: "1" })).rows).toEqual([]);
    expect((await listMail(outboxId, { search: recipient, page: "99" })).filter.page).toBe(2);
  });

  it("refuses a human who holds mail.read, a stranger and an unknown id", async () => {
    await expect(listMail(humanId, {})).rejects.toBeInstanceOf(AccessDenied);
    await expect(listMail("00000000-0000-4000-8000-000000000000", {})).rejects.toBeInstanceOf(AccessDenied);
  });
});
