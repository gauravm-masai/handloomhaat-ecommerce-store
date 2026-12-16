// Customers and the visit funnel against the development database. Everything is
// dated 2018, where nothing else is, and is removed afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { seedRoles } from "@/modules/access/setup";
import { getCustomerReport } from "@/modules/analytics/customers";
import { recordStep } from "@/modules/funnel/record";
import { purgeShopper } from "../support/db";
import { purgeStaff } from "../support/staff";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const marker = `customers${Date.now()}`;
const query = { from: "2018-03-01", to: "2018-03-10" };
const at = (value: string) => new Date(`${value}+05:30`);
const visitors = [crypto.randomUUID(), crypto.randomUUID()];
const customers: string[] = [];
let owner = "";
let administrator = "";

async function staff(who: string, code: string) {
  const role = await db.role.findUniqueOrThrow({ where: { code }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: who, email: `${who}.${marker}@staff-test.invalid`, roles: { create: { roleId: role.id } } }, select: { id: true } });
  return user.id;
}

async function shopper(key: string, createdAt: Date, orders: Date[]) {
  const { id } = await db.customer.create({ data: { email: `${key}.${marker}@reports.invalid`, name: key, birthDate: new Date("1990-01-01"), createdAt }, select: { id: true } });
  customers.push(id);
  for (const [i, when] of orders.entries()) {
    const attempt = await db.checkoutAttempt.create({ data: { customerId: id, status: "CONFIRMED", cartVersion: BigInt(i), quoteJson: {}, quoteHash: `${marker}-${key}-${i}` }, select: { id: true } });
    await db.order.create({ data: { customerId: id, checkoutAttemptId: attempt.id, status: "DELIVERED", confirmedAt: when, addressSnapshot: {}, policySnapshot: {}, promisedDate: when, totalPaise: 100n } });
  }
}

beforeAll(async () => {
  await seedRoles(db);
  owner = await staff("owner", "business_owner");
  administrator = await staff("admin", "access_admin");
  await shopper("new", at("2018-03-02T10:00:00"), [at("2018-03-03T10:00:00"), at("2018-03-04T10:00:00")]);
  await shopper("old", at("2018-01-01T10:00:00"), [at("2018-02-01T10:00:00"), at("2018-03-05T10:00:00")]);
  await shopper("idle", at("2018-03-06T10:00:00"), []);
  const [buyer, looker] = visitors;
  for (const [i, step] of (["PRODUCT_VIEW", "CART", "CHECKOUT", "CONFIRMATION"] as const).entries()) {
    await recordStep(buyer, step, `${marker}:buyer:${i}`, at(`2018-03-03T10:0${i}:00`));
  }
  await recordStep(looker, "PRODUCT_VIEW", `${marker}:looker`, at("2018-03-03T11:00:00"));
});

afterAll(async () => {
  await db.funnelEvent.deleteMany({ where: { visitorId: { in: visitors } } });
  for (const id of customers) {
    await purgeShopper(db, id);
    await db.customer.delete({ where: { id } });
  }
  await purgeStaff(db, marker);
  await db.$disconnect();
});

describe("customers and funnel", () => {
  it("counts registrations and each buyer once, as first-time or returning", async () => {
    const report = await getCustomerReport(owner, query);
    expect(report).toMatchObject({ registrations: 2, buyers: 2, firstTime: 1, returning: 1 });
  });

  it("follows the visits, ignoring a repeated event", async () => {
    await recordStep(visitors[1], "PRODUCT_VIEW", `${marker}:looker`, at("2018-03-03T11:00:00"));
    const report = await getCustomerReport(owner, query);
    expect(report.funnel.steps.map((s) => s.sessions)).toEqual([2, 1, 1, 1]);
    expect(report.funnel.steps[3].percent).toBe(50);
  });

  it("returns totals only", async () => {
    const text = JSON.stringify(await getCustomerReport(owner, query));
    for (const secret of [marker, ...visitors, ...customers]) expect(text).not.toContain(secret);
  });

  it("is only for someone who may read reports", async () => {
    await expect(getCustomerReport(administrator, query)).rejects.toThrow(AccessDenied);
  });
});
