// Maker onboarding and login linking against the development database. Everything it
// makes is fictional, carries the run's marker and is removed afterwards.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { getStaffRecord, listMakerOptions, setStaffStatus, setStaffWeaver } from "@/modules/access/staff";
import { createMaker, getMaker, listMakers } from "@/modules/artisans/service";

vi.mock("server-only", () => ({}));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const marker = `artisans${Date.now()}`;
const actors: Record<string, string> = {};

async function actor(name: string, roleCode?: string) {
  const user = await db.staffUser.create({ data: { name, email: `${name}.${marker}@staff-test.invalid` }, select: { id: true } });
  if (roleCode) {
    const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
    await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
  }
  actors[name] = user.id;
}

const form = (extra: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  name: `Meena ${marker}`,
  location: "Pochampally",
  state: "Telangana",
  specialities: `Ikat, Craft${marker}`,
  story: "A fictional maker used by the tests.",
  ...extra,
});

beforeAll(async () => {
  await seedRoles(db);
  await actor("manager", ROLE_CODES.artisanManager);
  await actor("catalog", ROLE_CODES.catalog);
  await actor("admin", ROLE_CODES.accessAdmin);
  await actor("first", ROLE_CODES.artisan);
  await actor("second", ROLE_CODES.artisan);
  await actor("plain", ROLE_CODES.marketing);
});

afterAll(async () => {
  // Staff first: a maker with a login cannot be removed.
  await purgeStaff(db, marker);
  await db.weaver.deleteMany({ where: { name: { contains: marker } } });
  await db.$disconnect();
});

describe("maker onboarding", () => {
  it("refuses anyone who does not manage artisan profiles", async () => {
    for (const name of ["catalog", "first"]) {
      await expect(listMakers(actors[name], {}), name).rejects.toThrow(AccessDenied);
      await expect(createMaker(actors[name], form()), name).rejects.toThrow(AccessDenied);
      await expect(getMaker(actors[name], randomUUID()), name).rejects.toThrow(AccessDenied);
    }
    expect(await db.weaver.count({ where: { name: { contains: marker } } })).toBe(0);
  });

  it("creates one profile without a login, even when sent twice", async () => {
    const input = form();
    const [a, b] = await Promise.all([createMaker(actors.manager, input), createMaker(actors.manager, input)]);
    expect(a).toEqual({ ok: true, id: input.id });
    expect(b).toEqual(a);
    const saved = await getMaker(actors.manager, input.id);
    expect(saved).toMatchObject({ login: "none", products: 0, specialities: ["Ikat", `Craft${marker}`] });
    expect(saved?.code).toMatch(/^WV-NEW-[0-9A-F]{6}$/);
    expect(await db.auditLog.count({ where: { target: `weaver:${input.id}`, actorId: actors.manager } })).toBe(1);
  });

  it("treats the same name as a different person", async () => {
    const result = await createMaker(actors.manager, form());
    expect(result.ok).toBe(true);
    const list = await listMakers(actors.manager, { q: marker });
    expect(list.total).toBe(2);
    expect(new Set(list.rows.map((r) => r.slug)).size).toBe(2);
  });

  it("finds a maker by part of a craft, by state and by town", async () => {
    expect((await listMakers(actors.manager, { q: `raft${marker}`.toUpperCase() })).total).toBe(2);
    expect((await listMakers(actors.manager, { q: marker, state: "Telangana" })).total).toBe(2);
    expect((await listMakers(actors.manager, { q: marker, state: "Assam" })).total).toBe(0);
    expect((await listMakers(actors.manager, { q: "pochampal" })).total).toBeGreaterThanOrEqual(2);
  });

  it("names the field that is wrong and saves nothing", async () => {
    expect(await createMaker(actors.manager, form({ state: "Atlantis" }))).toEqual({ ok: false, problem: "state" });
  });
});

describe("optional login", () => {
  let maker = "";
  beforeAll(async () => {
    const input = form({ name: `Linked ${marker}` });
    await createMaker(actors.manager, input);
    maker = input.id;
  });

  it("is linked only by access administration, to an Artisan / Weaver account", async () => {
    await expect(setStaffWeaver(actors.manager, actors.first, maker)).rejects.toThrow(AccessDenied);
    await expect(listMakerOptions(actors.manager)).rejects.toThrow(AccessDenied);
    expect(await setStaffWeaver(actors.admin, actors.plain, maker)).toEqual({ ok: false, problem: "ineligible" });
    expect(await setStaffWeaver(actors.admin, actors.first, randomUUID())).toEqual({ ok: false, problem: "maker" });
  });

  it("allows one login for a maker, even when two are linked at once", async () => {
    const results = await Promise.all([setStaffWeaver(actors.admin, actors.first, maker), setStaffWeaver(actors.admin, actors.second, maker)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, problem: "taken" }]);
    expect((await getMaker(actors.manager, maker))?.login).toBe("linked");
  });

  it("keeps the profile when the login is deactivated, then removed", async () => {
    const holder = (await db.staffUser.findFirstOrThrow({ where: { weaverId: maker }, select: { id: true } })).id;
    await setStaffStatus(actors.admin, holder, "DEACTIVATED");
    expect((await getMaker(actors.manager, maker))?.login).toBe("disabled");
    expect((await getStaffRecord(actors.admin, holder))?.weaverId).toBe(maker);

    expect(await setStaffWeaver(actors.admin, holder, null)).toEqual({ ok: true });
    expect((await getMaker(actors.manager, maker))?.login).toBe("none");
  });
});
