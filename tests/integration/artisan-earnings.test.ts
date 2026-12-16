// An artisan's own figures against the development database. All of it is fictional
// and removed afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { makeMaker, purgeCatalogue } from "../support/catalogue";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { getMyEarnings } from "@/modules/artisans/earnings";

vi.mock("server-only", () => ({}));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const db = getDb();
const marker = `earn${Date.now()}`;
const actors: Record<string, string> = {};
let maker = "";

async function actor(name: string, roleCode: string, weaverId?: string) {
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name, email: `${name}.${marker}@staff-test.invalid`, weaverId, roles: { create: { roleId: role.id } } }, select: { id: true } });
  actors[name] = user.id;
}
const entry = (weaverId: string, key: string, amountPaise: bigint, day: number, paidAt: Date | null = null) => ({
  weaverId,
  eventKey: `test:${marker}:${key}`,
  amountPaise,
  entryDate: new Date(Date.UTC(2026, 11, day)),
  paidAt,
});

beforeAll(async () => {
  await seedRoles(db);
  const first = await makeMaker(db, marker, "first");
  const second = await makeMaker(db, marker, "second");
  maker = first.id;
  await actor("mine", ROLE_CODES.artisan, first.id);
  await actor("other", ROLE_CODES.artisan, second.id);
  await actor("loose", ROLE_CODES.artisan);
  await actor("manager", ROLE_CODES.artisanManager);
  // Ten entries of ₹100, more than one page, and one of the other maker's.
  await db.earningEntry.createMany({
    data: [...Array.from({ length: 10 }, (_, i) => entry(first.id, `a${i}`, 10_000n, i + 1)), entry(second.id, "b", 99_900n, 1)],
  });
});

afterAll(async () => {
  await db.earningEntry.deleteMany({ where: { eventKey: { startsWith: `test:${marker}:` } } });
  await purgeStaff(db, marker);
  await purgeCatalogue(db, marker);
  await db.$disconnect();
});

describe("an artisan's earnings", () => {
  it("totals every entry, not only the page shown, newest first", async () => {
    const first = await getMyEarnings(actors.mine);
    expect(first).toMatchObject({ linked: true, total: 10, pages: 2, page: 1, totalPaise: 100_000, paidPaise: 0, pendingPaise: 100_000 });
    expect(first.entries).toHaveLength(8);
    expect(first.entries[0].entered).toBe("2026-12-10");
    const second = await getMyEarnings(actors.mine, "2");
    expect(second.entries.map((e) => e.entered)).toEqual(["2026-12-02", "2026-12-01"]);
    expect(second.totalPaise).toBe(100_000);
  });

  it("shows only the signed-in artisan's own", async () => {
    expect(await getMyEarnings(actors.other)).toMatchObject({ total: 1, totalPaise: 99_900 });
    expect(await getMyEarnings(actors.loose)).toMatchObject({ linked: false, total: 0, totalPaise: 0 });
    await expect(getMyEarnings(actors.manager)).rejects.toThrow(AccessDenied);
  });

  it("moves an entry from pending to paid once", async () => {
    const paidAt = new Date("2026-12-15T10:00:00Z");
    for (let run = 0; run < 2; run++) await db.earningEntry.updateMany({ where: { eventKey: `test:${marker}:a0`, paidAt: null }, data: { paidAt } });
    expect(await getMyEarnings(actors.mine)).toMatchObject({ totalPaise: 100_000, paidPaise: 10_000, pendingPaise: 90_000 });
    expect(await db.earningEntry.count({ where: { weaverId: maker } })).toBe(10);
  });
});
