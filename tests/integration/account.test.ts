// My Account data against the development database: addresses, measurement profiles and
// consents. Every call takes the shopper from the caller, so these tests check that one
// shopper can never read or change another's rows.
import { existsSync } from "node:fs";
import { afterAll, describe, expect, it, vi } from "vitest";
import { purgeShopper } from "../support/db";
import { getDb } from "@/lib/db";
import {
  deleteMeasurementProfile,
  getConsents,
  listAddresses,
  listMeasurementProfiles,
  makeDefaultAddress,
  removeAddress,
  saveAddress,
  saveConsents,
  saveMeasurementProfile,
} from "@/modules/account/service";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

const db = getDb();
const stamp = Date.now();
const made: string[] = [];
async function shopper(tag: string) {
  const c = await db.customer.create({ data: { email: `${tag}.${stamp}@account-test.invalid`, name: "Asha Rao", birthDate: new Date("1990-04-12") } });
  made.push(c.id);
  return c.id;
}
afterAll(async () => {
  for (const id of made) await purgeShopper(db, id);
  await db.customer.deleteMany({ where: { id: { in: made } } });
  await db.$disconnect();
});

const address = (over: Record<string, string> = {}) => ({ recipientName: "Asha Rao", phone: "9876543210", line1: "12 Lake Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001", ...over });
const GOOD: Record<string, string> = { bust: "36", underbust: "31", waist: "30", shoulder: "14", armhole: "16", sleeveLength: "8", upperArm: "12", frontNeckDepth: "6", backNeckDepth: "8", blouseLength: "15" };

describe("addresses", () => {
  it("makes the first one the default, moves the default, and promotes another when it is removed", async () => {
    const me = await shopper("addr");
    expect(await saveAddress(me, null, address())).toEqual({ ok: true });
    expect(await saveAddress(me, null, address({ recipientName: "Meera Rao", city: "Mumbai" }))).toEqual({ ok: true });
    let list = await listAddresses(me);
    expect(list).toHaveLength(2);
    expect(list.filter((a) => a.isDefault)).toHaveLength(1);
    expect(list[0].recipientName).toBe("Asha Rao");

    const meera = list.find((a) => a.recipientName === "Meera Rao")!;
    expect(await makeDefaultAddress(me, meera.id)).toEqual({ ok: true });
    list = await listAddresses(me);
    expect(list[0].id).toBe(meera.id);
    expect(list.filter((a) => a.isDefault)).toHaveLength(1);

    expect(await removeAddress(me, meera.id)).toEqual({ ok: true });
    list = await listAddresses(me);
    expect(list).toHaveLength(1);
    expect(list[0].isDefault).toBe(true);
  });

  it("names the wrong field and refuses a stale edit", async () => {
    const me = await shopper("addr2");
    const bad = await saveAddress(me, null, address({ phone: "123" }));
    expect(bad).toMatchObject({ ok: false, reason: "invalid", errors: { phone: "phone" } });
    await saveAddress(me, null, address());
    const [row] = await listAddresses(me);
    expect(await saveAddress(me, row.id, { ...address({ city: "Nashik" }), version: row.version })).toEqual({ ok: true });
    // The same form sent again carries the old version.
    expect(await saveAddress(me, row.id, { ...address({ city: "Thane" }), version: row.version })).toMatchObject({ ok: false, reason: "stale" });
  });

  it("never lets one shopper touch another's address", async () => {
    const [a, b] = [await shopper("own-a"), await shopper("own-b")];
    await saveAddress(a, null, address());
    const [row] = await listAddresses(a);
    expect(await saveAddress(b, row.id, address({ city: "Hijack" }))).toMatchObject({ ok: false, reason: "not_found" });
    expect(await makeDefaultAddress(b, row.id)).toMatchObject({ ok: false, reason: "not_found" });
    expect(await removeAddress(b, row.id)).toMatchObject({ ok: false, reason: "not_found" });
    expect(await listAddresses(b)).toHaveLength(0);
    expect((await listAddresses(a))[0].city).toBe("Pune");
  });
});

describe("measurement profiles", () => {
  it("saves all ten as quarter-inches, versions edits, and refuses duplicate names", async () => {
    const me = await shopper("meas");
    expect(await saveMeasurementProfile(me, null, { name: "Asha", values: { ...GOOD, bust: "36.25" } })).toEqual({ ok: true });
    const [p] = await listMeasurementProfiles(me);
    expect(p.measurements.bust).toBe(145);
    expect(Object.keys(p.measurements)).toHaveLength(10);
    expect(p.version).toBe(1);

    expect(await saveMeasurementProfile(me, null, { name: " asha ", values: GOOD })).toMatchObject({ ok: false, reason: "duplicate" });
    expect(await saveMeasurementProfile(me, p.id, { name: "Asha", values: { ...GOOD, waist: "31" }, version: p.version })).toEqual({ ok: true });
    expect((await listMeasurementProfiles(me))[0].version).toBe(2);
    expect(await saveMeasurementProfile(me, p.id, { name: "Asha", values: GOOD, version: 1 })).toMatchObject({ ok: false, reason: "stale" });
  });

  it("rejects out-of-range values, non-quarter steps and underbust above bust", async () => {
    const me = await shopper("meas2");
    const r = await saveMeasurementProfile(me, null, { name: "X", values: { ...GOOD, bust: "90", waist: "30.3", underbust: "" } });
    expect(r).toMatchObject({ ok: false, reason: "measurements", errors: { bust: "range", waist: "format", underbust: "required" } });
    expect(await saveMeasurementProfile(me, null, { name: "X", values: { ...GOOD, underbust: "40" } })).toMatchObject({ ok: false, errors: { underbust: "underbust" } });
    expect(await saveMeasurementProfile(me, null, { name: "  ", values: GOOD })).toMatchObject({ ok: false, reason: "name" });
    expect(await listMeasurementProfiles(me)).toHaveLength(0);
  });

  it("keeps profiles private and blocks deleting one that a bag line uses", async () => {
    const [a, b] = [await shopper("meas-a"), await shopper("meas-b")];
    await saveMeasurementProfile(a, null, { name: "Asha", values: GOOD });
    const [p] = await listMeasurementProfiles(a);
    expect(await listMeasurementProfiles(b)).toHaveLength(0);
    expect(await deleteMeasurementProfile(b, p.id)).toMatchObject({ ok: false, reason: "not_found" });
    expect(await saveMeasurementProfile(b, p.id, { name: "Hijack", values: GOOD })).toMatchObject({ ok: false, reason: "not_found" });

    const variant = await db.variant.findFirstOrThrow({ select: { id: true } });
    await db.cartLine.create({
      data: { customerId: a, variantId: variant.id, configKey: `test-${stamp}`, quantity: 1, firstPricePaise: BigInt(100000), configSnapshot: { stitching: null, customColour: null, profile: { id: p.id, version: 1 } } },
    });
    expect(await deleteMeasurementProfile(a, p.id)).toMatchObject({ ok: false, reason: "in_bag" });
    await db.cartLine.deleteMany({ where: { customerId: a } });
    expect(await deleteMeasurementProfile(a, p.id)).toEqual({ ok: true });
  });
});

describe("consents", () => {
  it("changes each choice on its own and clears the time when withdrawn", async () => {
    const me = await shopper("consent");
    const t1 = new Date("2026-12-01T10:00:00Z");
    await saveConsents(me, { marketing: false, ai: true, tryOn: false }, t1);
    let c = await getConsents(me);
    expect(c).toMatchObject({ marketing: false, ai: true, tryOn: false });
    expect(c?.aiAt?.toISOString()).toBe(t1.toISOString());

    // Saving again with only try-on changed leaves the AI timestamp as it was.
    await saveConsents(me, { marketing: false, ai: true, tryOn: true }, new Date("2026-12-05T10:00:00Z"));
    c = await getConsents(me);
    expect(c?.aiAt?.toISOString()).toBe(t1.toISOString());
    expect(c?.tryOn).toBe(true);

    await saveConsents(me, { marketing: true, ai: false, tryOn: false });
    c = await getConsents(me);
    expect(c).toMatchObject({ marketing: true, ai: false, tryOn: false, aiAt: null, tryOnAt: null });
  });
});
