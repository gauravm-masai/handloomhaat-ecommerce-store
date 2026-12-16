// Made-to-order work from a real mixed purchase against the development database.
// All of it is fictional and removed afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { makeMaker, makePiece, purgeCatalogue } from "../support/catalogue";
import { purgeShopper } from "../support/db";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { listJobs, markReady, saveJobResponse } from "@/modules/artisans/jobs";
import { addLine, getCart } from "@/modules/cart/service";
import { MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";
import { confirmCheckout, reviewCheckout } from "@/modules/checkout/service";
import { advanceOrder, recoverStart } from "@/modules/fulfilment/service";
import { getPackingWaitMs } from "@/modules/fulfilment/settings";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const db = getDb();
const marker = `jobs${Date.now()}`;
const actors: Record<string, string> = {};
let shopper = "";
let maker = "";

async function actor(name: string, roleCode: string, weaverId?: string) {
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name, email: `${name}.${marker}@staff-test.invalid`, weaverId, roles: { create: { roleId: role.id } } }, select: { id: true } });
  actors[name] = user.id;
}
const queue = (who: string, scope: "all" | "own", now?: Date) => listJobs(actors[who], scope, scope === "all" ? { maker } : {}, now);

beforeAll(async () => {
  await seedRoles(db);
  const first = await makeMaker(db, marker, "first");
  const second = await makeMaker(db, marker, "second");
  maker = first.id;
  await actor("manager", ROLE_CODES.artisanManager);
  await actor("mine", ROLE_CODES.artisan, first.id);
  await actor("other", ROLE_CODES.artisan, second.id);
  await actor("loose", ROLE_CODES.artisan);
  await actor("catalog", ROLE_CODES.catalog);
  const piece = await makePiece(db, marker, "blouse", "PUBLISHED", first.id);
  await db.product.update({
    where: { id: piece.id },
    data: { stitchingAllowed: true, customColourAllowed: true, stitchingOptions: { designs: ["Princess cut"], necklines: ["Round"], sleeves: ["Sleeveless", "Elbow"], linings: [] } },
  });
  shopper = (await db.customer.create({ data: { email: `${marker}@checkout-test.invalid`, name: "Asha", birthDate: new Date("1990-01-01") }, select: { id: true } })).id;

  const base = { slug: piece.slug, sku: piece.code };
  const stitch = (sleeves: string) => ({ designs: "Princess cut", necklines: "Round", sleeves });
  for (const line of [
    { stitching: stitch("Sleeveless"), customColour: null, quantity: 1 },
    { stitching: stitch("Elbow"), customColour: null, quantity: 1 },
    { stitching: null, customColour: "#1a6b6b", quantity: 2 },
    { stitching: null, customColour: null, quantity: 1 },
  ]) {
    const added = await addLine(shopper, { ...base, ...line });
    if (!added.ok) throw new Error(`not added: ${JSON.stringify(added)}`);
  }
  const measures: Record<string, string> = Object.fromEntries(MEASUREMENT_FIELDS.map((f) => [f.key, String(f.min)]));
  const stitched = (await getCart(shopper)).lines.filter((l) => l.stitching);
  const review = await reviewCheckout(shopper, {
    addressId: null,
    address: { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" },
    saveAddress: false,
    billing: null,
    gift: { wrap: false, message: "", hidePrices: false },
    measurements: Object.fromEntries(stitched.map((l) => [l.id, measures])),
  });
  if (!review.ok) throw new Error(`review failed: ${JSON.stringify(review)}`);
  const attempt = await db.checkoutAttempt.findFirstOrThrow({ where: { customerId: shopper, status: "OPEN" } });
  const pay = { attemptId: attempt.id, reference: `ref-${marker}`, method: "UPI", outcome: "SUCCESS" } as const;
  const bought = await confirmCheckout(shopper, pay);
  if (bought.kind !== "confirmed") throw new Error(`not confirmed: ${JSON.stringify(bought)}`);
  // Sent again, as a double click or a retry would.
  await confirmCheckout(shopper, pay);
});

afterAll(async () => {
  await purgeShopper(db, shopper);
  await db.customer.deleteMany({ where: { id: shopper } });
  // Staff first: the artisan logins point at the makers.
  await purgeStaff(db, marker);
  await purgeCatalogue(db, marker);
  await db.$disconnect();
});

describe("custom production queue", () => {
  it("has one job for each made-to-order line, and none for the ready one", async () => {
    const { jobs, total } = await queue("manager", "all");
    expect(total).toBe(3);
    expect(jobs.map((j) => j.quantity).sort()).toEqual([1, 1, 2]);
    expect(new Set(jobs.map((j) => j.ref)).size).toBe(3);
    const sleeveless = jobs.find((j) => j.stitching?.some(([, v]) => v === "Sleeveless"))!;
    expect(sleeveless.measurements).toHaveLength(8);
    expect(sleeveless.measurements.find((m) => m.key === "bust")?.inches).toBe("28");
    expect(jobs.find((j) => j.stitching?.some(([, v]) => v === "Elbow"))!.measurements).toHaveLength(10);
    expect(jobs.find((j) => j.customColour)).toMatchObject({ colour: "#1a6b6b", swatch: "#1a6b6b", stitching: null, measurements: [] });
    // Nothing about the buyer goes to the workroom.
    expect(JSON.stringify(jobs)).not.toMatch(/Asha|Park Road|9876543210|checkout-test/);
  });

  it("marks unfinished work overdue the day after it is due", async () => {
    const [job] = (await queue("manager", "all")).jobs;
    const due = new Date(`${job.due}T06:00:00Z`);
    expect((await queue("manager", "all", due)).jobs[0].overdue).toBe(false);
    expect((await queue("manager", "all", new Date(due.getTime() + 86_400_000))).jobs[0].overdue).toBe(true);
  });

  it("shows an artisan only their own maker's work", async () => {
    expect((await queue("mine", "own")).total).toBe(3);
    expect((await queue("other", "own")).total).toBe(0);
    expect((await queue("loose", "own")).linked).toBe(false);
    await expect(queue("mine", "all")).rejects.toThrow(AccessDenied);
    await expect(queue("catalog", "all")).rejects.toThrow(AccessDenied);
    await expect(queue("catalog", "own")).rejects.toThrow(AccessDenied);
    const [job] = (await queue("manager", "all")).jobs;
    await expect(saveJobResponse(actors.other, "own", job.id, "Not mine", "")).rejects.toThrow(AccessDenied);
    await expect(saveJobResponse(actors.loose, "own", job.id, "Not mine", "")).rejects.toThrow(AccessDenied);
    await expect(saveJobResponse(actors.mine, "all", job.id, "Not mine", "")).rejects.toThrow(AccessDenied);
  });

  it("records a response with its writer and refuses a stale one", async () => {
    const [job] = (await queue("manager", "all")).jobs;
    expect(await saveJobResponse(actors.mine, "own", job.id, "  ", "")).toEqual({ ok: false, problem: "invalid" });
    expect(await saveJobResponse(actors.mine, "own", job.id, "I can do this.", "")).toEqual({ ok: true });
    expect(await saveJobResponse(actors.mine, "own", job.id, "I can do this.", "")).toEqual({ ok: true });
    expect(await saveJobResponse(actors.manager, "all", job.id, "Spoke to them.", "")).toEqual({ ok: false, problem: "conflict" });
    expect((await queue("manager", "all")).jobs[0].response).toMatchObject({ text: "I can do this.", by: "mine" });
    expect(await db.auditLog.count({ where: { target: `production_job:${job.id}` } })).toBe(1);
  });
});

const orderOf = async (jobId: string) => (await db.productionJob.findUniqueOrThrow({ where: { id: jobId }, select: { orderItem: { select: { order: true } } } })).orderItem.order;
const eventsOf = async (orderId: string, type: string) => db.orderEvent.findMany({ where: { orderId, type } });

describe("marking work ready", () => {
  const at = new Date("2026-12-17T09:00:00+05:30");

  it("waits for the last piece, records who pressed it and starts once", async () => {
    const [one, two, three] = (await queue("manager", "all")).jobs;
    await expect(markReady(actors.other, "own", one.id, at)).rejects.toThrow(AccessDenied);
    expect(await markReady(actors.mine, "own", one.id, at)).toEqual({ ok: true, waiting: 2, startsAt: null });
    expect(await markReady(actors.manager, "all", two.id, at)).toEqual({ ok: true, waiting: 1, startsAt: null });
    expect((await orderOf(three.id)).nextDueAt).toBeNull();

    // Both press the last one at once.
    const both = await Promise.all([markReady(actors.mine, "own", three.id, at), markReady(actors.manager, "all", three.id, at)]);
    const starts = new Date(at.getTime() + (await getPackingWaitMs()));
    // A ready saree is on the order too, so it waits.
    expect(both).toEqual([{ ok: true, waiting: 0, startsAt: starts }, { ok: true, waiting: 0, startsAt: starts }]);
    const order = await orderOf(three.id);
    expect(await eventsOf(order.id, "JOB_READY")).toHaveLength(3);
    expect(await eventsOf(order.id, "ALL_READY")).toHaveLength(1);
    const row = await db.productionJob.findUniqueOrThrow({ where: { id: one.id } });
    expect(row).toMatchObject({ state: "READY", readyByKind: "STAFF", readyById: actors.mine });
    const shown = (await queue("manager", "all")).jobs.find((j) => j.id === one.id)!;
    expect(shown.ready).toEqual({ by: "mine", at });
    expect(await saveJobResponse(actors.mine, "own", one.id, "Too late", "")).toEqual({ ok: false, problem: "finished" });
  });

  it("starts an order the normal start missed, at 23:59 IST and no earlier", async () => {
    const [job] = (await queue("manager", "all")).jobs;
    const { id } = await orderOf(job.id);
    // As if the start had failed to be scheduled.
    await db.order.update({ where: { id }, data: { nextDueAt: null } });
    const endOfDay = new Date("2026-12-17T23:59:00+05:30");
    expect(await recoverStart(id, new Date(endOfDay.getTime() - 1))).toBe(false);
    expect(await recoverStart(id, endOfDay)).toBe(true);
    expect(await recoverStart(id, endOfDay)).toBe(false);
    expect((await eventsOf(id, "PACKING_STARTED")).map((e) => e.actorKind)).toEqual(["SYSTEM"]);

    // Packed, shipped, delivered: one a minute, and a second run adds nothing.
    const later = new Date(endOfDay.getTime() + 3 * 60_000);
    await Promise.all([advanceOrder(id, later), advanceOrder(id, later)]);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).status).toBe("DELIVERED");
    expect(await eventsOf(id, "PACKED")).toHaveLength(1);
  });

  it("starts an all-custom order at once, under the AI agent", async () => {
    const piece = await db.product.findFirstOrThrow({ where: { code: { contains: marker } }, select: { slug: true, code: true } });
    const added = await addLine(shopper, { slug: piece.slug, sku: piece.code, stitching: null, customColour: "#1a6b6b", quantity: 1 });
    if (!added.ok) throw new Error("not added");
    const review = await reviewCheckout(shopper, {
      addressId: null,
      address: { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" },
      saveAddress: false,
      billing: null,
      gift: { wrap: false, message: "", hidePrices: false },
      measurements: {},
    });
    if (!review.ok) throw new Error(`review failed: ${JSON.stringify(review)}`);
    const bought = await confirmCheckout(shopper, { attemptId: review.attemptId, reference: `ref2-${marker}`, method: "UPI", outcome: "SUCCESS" });
    if (bought.kind !== "confirmed") throw new Error("not confirmed");
    const job = await db.productionJob.findFirstOrThrow({ where: { orderItem: { orderId: bought.orderId } } });
    expect(await markReady(actors.mine, "own", job.id, at)).toEqual({ ok: true, waiting: 0, startsAt: at });
    expect(await advanceOrder(bought.orderId, at)).toBe(1);
    expect((await eventsOf(bought.orderId, "PACKING_STARTED")).map((e) => e.actorKind)).toEqual(["AI_AGENT"]);
  });
});
