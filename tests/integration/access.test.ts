// Staff accounts and access rules against the development database. It makes its own
// fictional staff and custom roles and removes them. The real administrator is not used:
// the actor is a fixture holding the same permissions through a fixture role.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeShopper } from "../support/db";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied, assertPermission } from "@/modules/access/guard";
import { ROLE_CODES } from "@/modules/access/permissions";
import { listRoles, retireRole, saveRole } from "@/modules/access/roles";
import { seedRoles } from "@/modules/access/setup";
import { createStaff, listStaff, setStaffRoles, setStaffStatus, updateStaff } from "@/modules/access/staff";
import { register, signIn } from "@/modules/auth/service";
import { checkSession, linkState, sendSetPasswordLink, setPasswordFromLink, signInStaff } from "@/modules/staff-auth/service";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
const marker = `access${stamp}`;
const email = (name: string) => `${name}.${marker}@staff-test.invalid`;
const headers = () => new Headers({ "user-agent": "vitest" });
const GOOD = "Weave-Silk-2026";
let actor = "";

const roleId = async (code: string) => (await db.role.findUniqueOrThrow({ where: { code }, select: { id: true } })).id;
const made = async (name: string) => {
  const result = await createStaff(actor, { name, email: email(name.toLowerCase()) });
  if (!result.ok) throw new Error(result.problem);
  return result.id;
};
const tokenFor = async (address: string) => {
  const mail = await db.mailMessage.findFirstOrThrow({ where: { recipient: address, template: "staff-set-password" }, orderBy: { createdAt: "desc" } });
  return /token=([\w-]+)/.exec(mail.body)![1];
};
const sessions = (userId: string) => db.staffSession.findMany({ where: { userId } });

beforeAll(async () => {
  await seedRoles(db);
  const fixture = await db.role.create({ data: { code: `custom_${marker}`, name: `Fixture administrator ${marker}` }, select: { id: true } });
  const grants = await db.permission.findMany({ where: { code: { startsWith: "access." } } });
  await db.rolePermission.createMany({ data: grants.map((g) => ({ roleId: fixture.id, permissionId: g.id })) });
  actor = (await db.staffUser.create({ data: { name: "Fixture Admin", email: email("admin") }, select: { id: true } })).id;
  await db.staffRole.create({ data: { staffUserId: actor, roleId: fixture.id } });
});

afterAll(async () => {
  await purgeStaff(db, marker);
  const customer = await db.customer.findUnique({ where: { email: email("both") }, select: { id: true } });
  if (customer) {
    await purgeShopper(db, customer.id);
    await db.customer.delete({ where: { id: customer.id } });
  }
  await db.$disconnect();
});

describe("staff accounts", () => {
  it("creates one account, sends one link and points a duplicate at it", async () => {
    const first = await createStaff(actor, { name: "  Ravi Test ", email: ` RAVI.${marker}@Staff-Test.invalid ` });
    expect(first).toMatchObject({ ok: true, mail: "sent" });
    const again = await createStaff(actor, { name: "Someone Else", email: email("ravi") });
    expect(again).toEqual({ ok: false, problem: "duplicate", existingId: first.ok ? first.id : "" });
    expect(await db.mailMessage.count({ where: { recipient: email("ravi") } })).toBe(1);
    const { rows } = await listStaff(actor, { q: email("ravi") });
    expect(rows).toMatchObject([{ name: "Ravi Test", email: email("ravi"), roles: [] }]);
  });

  it("rejects a blank name and a bad email without saving", async () => {
    expect(await createStaff(actor, { name: " ", email: email("blank") })).toEqual({ ok: false, problem: "name" });
    expect(await createStaff(actor, { name: "Blank", email: "nope" })).toEqual({ ok: false, problem: "email" });
    expect(await db.staffUser.count({ where: { email: email("blank") } })).toBe(0);
  });

  it("uses a set-password link once, and then signs the person in", async () => {
    const id = await made("Meena");
    const token = await tokenFor(email("meena"));
    expect(await linkState(token)).toBe("valid");
    expect(await linkState(token, new Date(Date.now() + 31 * 60_000))).toBe("expired");
    expect(await setPasswordFromLink({ token, password: "password1", confirm: "password1" })).toEqual({ ok: false, reason: "common" });
    expect(await setPasswordFromLink({ token, password: GOOD, confirm: GOOD })).toEqual({ ok: true });
    expect(await setPasswordFromLink({ token, password: GOOD, confirm: GOOD })).toEqual({ ok: false, reason: "link" });
    expect(await signInStaff({ email: email("meena"), password: GOOD }, headers())).toEqual({ ok: true, staffId: id });
    expect(await sessions(id)).toHaveLength(1);
  });

  it("ends an idle session and one older than eight hours", async () => {
    const id = (await db.staffUser.findUniqueOrThrow({ where: { email: email("meena") } })).id;
    const [session] = await sessions(id);
    expect(await checkSession(session.id, new Date(session.updatedAt.getTime() + 29 * 60_000))).toBe(true);
    expect(await checkSession(session.id, new Date(Date.now() + 9 * 60 * 60_000))).toBe(false);
    expect(await sessions(id)).toHaveLength(0);
  });

  it("pauses sign-in after ten failures in a row", async () => {
    for (let i = 0; i < 10; i++) expect((await signInStaff({ email: email("meena"), password: "wrong-password-x" }, headers())).ok).toBe(false);
    expect(await signInStaff({ email: email("meena"), password: GOOD }, headers())).toEqual({ ok: false });
    expect(await signInStaff({ email: email("meena"), password: GOOD }, headers(), new Date(Date.now() + 16 * 60_000))).toMatchObject({ ok: true });
  });

  it("deactivation ends sessions, blocks sign-in and denies the next action; reactivation restores current roles", async () => {
    const id = (await db.staffUser.findUniqueOrThrow({ where: { email: email("meena") } })).id;
    await setStaffRoles(actor, id, [await roleId(ROLE_CODES.catalog)]);
    await assertPermission(id, "catalog.edit");
    expect(await setStaffStatus(actor, id, "DEACTIVATED")).toMatchObject({ ok: true });
    expect(await sessions(id)).toHaveLength(0);
    expect(await signInStaff({ email: email("meena"), password: GOOD }, headers())).toEqual({ ok: false });
    await expect(assertPermission(id, "catalog.edit")).rejects.toThrow(AccessDenied);
    expect(await sendSetPasswordLink(id)).toBe(false);
    await setStaffStatus(actor, id, "ACTIVE");
    await assertPermission(id, "catalog.edit");
  });

  it("keeps roles when details change and cancels links sent to the old address", async () => {
    const id = await made("Old");
    await setStaffRoles(actor, id, [await roleId(ROLE_CODES.marketing)]);
    const token = await tokenFor(email("old"));
    expect(await updateStaff(actor, id, { name: "New Name", email: email("new") })).toMatchObject({ ok: true });
    expect(await linkState(token)).toBe("invalid");
    expect(await db.staffRole.count({ where: { staffUserId: id } })).toBe(1);
    expect(await updateStaff(actor, id, { name: "New Name", email: email("ravi") })).toMatchObject({ ok: false, problem: "duplicate" });
  });
});

describe("separation and protection", () => {
  it("keeps a shopper and a staff account with one email apart", async () => {
    const id = await made("Both");
    const shopper = await register({ name: "Both", email: email("both"), birthDate: "1990-01-01", password: GOOD, confirm: GOOD }, headers());
    expect(shopper).toEqual({ ok: true });
    // The shopper password opens nothing on the staff side.
    expect(await signInStaff({ email: email("both"), password: GOOD }, headers())).toEqual({ ok: false });
    expect(await signIn({ email: email("both"), password: GOOD }, headers())).toEqual({ ok: true });
    expect(await sessions(id)).toHaveLength(0);
  });

  it("refuses staff without access rights, and unknown actors", async () => {
    const id = (await db.staffUser.findUniqueOrThrow({ where: { email: email("meena") } })).id;
    await expect(listStaff(id, {})).rejects.toThrow(AccessDenied);
    await expect(createStaff(id, { name: "X", email: email("x") })).rejects.toThrow(AccessDenied);
    await expect(setStaffRoles(id, id, [])).rejects.toThrow(AccessDenied);
    await expect(listRoles("00000000-0000-0000-0000-000000000000")).rejects.toThrow(AccessDenied);
  });

  it("never edits the administrator or an AI identity, and never assigns a protected role", async () => {
    const admin = await db.staffUser.findFirstOrThrow({ where: { roles: { some: { role: { code: ROLE_CODES.accessAdmin } } } } });
    expect(await setStaffStatus(actor, admin.id, "DEACTIVATED")).toEqual({ ok: false, problem: "protected" });
    expect(await updateStaff(actor, admin.id, { name: "Changed", email: email("changed") })).toEqual({ ok: false, problem: "protected" });
    expect(await setStaffRoles(actor, admin.id, [])).toEqual({ ok: false, problem: "protected" });
    expect(await sendSetPasswordLink(admin.id)).toBe(false);

    const agent = await db.staffUser.findFirstOrThrow({ where: { kind: "AI_AGENT" } });
    expect(await setStaffStatus(actor, agent.id, "DEACTIVATED")).toEqual({ ok: false, problem: "missing" });
    expect(await signInStaff({ email: agent.email, password: GOOD }, headers())).toEqual({ ok: false });

    const target = (await db.staffUser.findUniqueOrThrow({ where: { email: email("meena") } })).id;
    for (const code of [ROLE_CODES.accessAdmin, ROLE_CODES.aiSupport, ROLE_CODES.outbox, ROLE_CODES.customer]) {
      expect(await setStaffRoles(actor, target, [await roleId(code)]), code).toEqual({ ok: false, problem: "role" });
    }
  });
});

describe("custom roles", () => {
  it("applies an edit on the next action and keeps what another role still grants", async () => {
    const id = (await db.staffUser.findUniqueOrThrow({ where: { email: email("ravi") } })).id;
    const name = `Catalog Editor ${marker}`;
    const created = await saveRole(actor, null, { name, permissions: ["catalog.view", "catalog.edit"] });
    if (!created.ok) throw new Error(created.problem);
    expect(await saveRole(actor, null, { name: `  catalog   EDITOR ${marker} `, permissions: [] })).toEqual({ ok: false, problem: "duplicate" });
    expect(await saveRole(actor, null, { name: `Bad ${marker}`, permissions: ["refund.process"] })).toEqual({ ok: false, problem: "permission" });
    expect(await saveRole(actor, await roleId(ROLE_CODES.catalog), { name, permissions: [] })).toEqual({ ok: false, problem: "locked" });

    await setStaffRoles(actor, id, [created.id]);
    await assertPermission(id, "catalog.edit");
    await expect(assertPermission(id, "catalog.publish")).rejects.toThrow(AccessDenied);
    await saveRole(actor, created.id, { name, permissions: ["catalog.view"] });
    await expect(assertPermission(id, "catalog.edit")).rejects.toThrow(AccessDenied);
    await setStaffRoles(actor, id, [created.id, await roleId(ROLE_CODES.catalog)]);
    await assertPermission(id, "catalog.edit");
  });

  it("retires a role only with a decision about the people shown, then refuses to assign it", async () => {
    const id = (await db.staffUser.findUniqueOrThrow({ where: { email: email("ravi") } })).id;
    const role = await db.role.findFirstOrThrow({ where: { name: `Catalog Editor ${marker}` } });
    const catalog = await roleId(ROLE_CODES.catalog);
    expect(await retireRole(actor, role.id, { replacementId: null, affected: [] })).toEqual({ ok: false, problem: "changed" });
    expect(await retireRole(actor, role.id, { replacementId: role.id, affected: [id] })).toEqual({ ok: false, problem: "replacement" });
    expect(await retireRole(actor, role.id, { replacementId: catalog, affected: [id] })).toMatchObject({ ok: true });
    expect(await db.staffRole.findMany({ where: { staffUserId: id }, select: { roleId: true } })).toEqual([{ roleId: catalog }]);
    expect(await setStaffRoles(actor, id, [role.id])).toEqual({ ok: false, problem: "role" });
  });

  it("records who changed what, and the log cannot be edited", async () => {
    const entries = await db.auditLog.findMany({ where: { actorId: actor } });
    expect(new Set(entries.map((e) => e.action))).toEqual(new Set(["staff.create", "staff.update", "staff.roles", "staff.status", "role.create", "role.update", "role.retire"]));
    expect(JSON.stringify(entries)).not.toContain(GOOD);
    await expect(db.auditLog.deleteMany({ where: { id: entries[0].id } })).rejects.toThrow();
  });
});
