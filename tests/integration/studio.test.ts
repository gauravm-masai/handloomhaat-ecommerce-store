// The studio's save, against the development database. It makes its own shoppers
// and removes them (and their lines and profiles) afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { getCart } from "@/modules/cart/service";
import { getStudioLine, listProfiles, saveStudioLine, type StudioInput } from "@/modules/cart/studio";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

const db = getDb();
const stamp = Date.now();
let anna = "";
let ben = "";
let saree: { slug: string; sku: string; stitching: Record<string, string>; sleeveless: boolean };

const make = async (name: string) =>
  (await db.customer.create({ data: { email: `${name}.${stamp}@studio-test.invalid`, name, birthDate: new Date("1990-01-01") }, select: { id: true } })).id;

const GOOD = { bust: "36", underbust: "32", waist: "30", shoulder: "14.5", armhole: "17", sleeveLength: "12", upperArm: "11", frontNeckDepth: "6", backNeckDepth: "7.25", blouseLength: "15" };

const input = (over: Partial<StudioInput> = {}): StudioInput => ({
  slug: saree.slug, sku: saree.sku, stitching: saree.stitching, customColour: null, measurements: GOOD, profileId: null, saveAs: null, note: null, ...over,
});

beforeAll(async () => {
  [anna, ben] = await Promise.all([make("anna"), make("ben")]);
  const product = await db.product.findFirstOrThrow({
    where: { status: "PUBLISHED", memberOnly: false, stitchingAllowed: true, variants: { some: { active: true, size: "" } } },
    include: { variants: { where: { active: true, size: "" }, take: 1 } },
  });
  const options = (product.stitchingOptions ?? {}) as Record<string, string[]>;
  const stitching = Object.fromEntries(["designs", "necklines", "sleeves", "linings"].filter((k) => options[k]?.length).map((k) => [k, options[k][0]]));
  saree = { slug: product.slug, sku: product.variants[0].sku, stitching, sleeveless: stitching.sleeves?.toLowerCase() === "sleeveless" };
});

afterAll(async () => {
  await db.cartLine.deleteMany({ where: { customerId: { in: [anna, ben] } } });
  await db.measurementProfile.deleteMany({ where: { customerId: { in: [anna, ben] } } });
  await db.customer.deleteMany({ where: { id: { in: [anna, ben] } } });
  await db.$disconnect();
});

describe("the studio's save", () => {
  it("saves measurements and a note with the line, and the bag shows them as saved", async () => {
    const saved = await saveStudioLine(anna, input({ note: "  Add hooks  " }));
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const line = await getStudioLine(anna, saved.lineId);
    expect(line?.config.measurements?.bust).toBe(144);
    expect(line?.config.measurements?.backNeckDepth).toBe(29);
    expect(line?.config.note).toBe("Add hooks");
    const cart = await getCart(anna);
    expect(cart.lines.find((l) => l.id === saved.lineId)?.measured).toBe(true);
  });

  it("blocks stitching with a missing or out-of-range measurement and saves nothing", async () => {
    const before = (await getCart(ben)).lines.length;
    const bad = await saveStudioLine(ben, input({ measurements: { ...GOOD, bust: "60", waist: "" } }));
    expect(bad).toMatchObject({ ok: false, reason: "measurements", errors: { bust: "range", waist: "required" } });
    const under = await saveStudioLine(ben, input({ measurements: { ...GOOD, underbust: "40" } }));
    expect(under).toMatchObject({ ok: false, errors: { underbust: "underbust" } });
    expect((await getCart(ben)).lines.length).toBe(before);
  });

  it("keeps two measurement sets of the same saree as separate lines", async () => {
    const a = await saveStudioLine(ben, input());
    const b = await saveStudioLine(ben, input({ measurements: { ...GOOD, bust: "38" } }));
    expect(a.ok && b.ok && a.lineId !== b.lineId).toBe(true);
  });

  it("edits one line only and clears measurements and note when stitching is removed", async () => {
    const mine = await saveStudioLine(anna, input({ measurements: { ...GOOD, bust: "40" }, note: "keep" }));
    const other = await saveStudioLine(anna, input({ measurements: { ...GOOD, bust: "34" } }));
    if (!mine.ok || !other.ok) throw new Error("setup failed");
    const edited = await saveStudioLine(anna, input({ lineId: mine.lineId, stitching: null, measurements: GOOD, note: "should vanish" }));
    expect(edited).toEqual({ ok: true, lineId: mine.lineId });
    const changed = await getStudioLine(anna, mine.lineId);
    expect(changed?.config.stitching).toBeNull();
    expect(changed?.config.measurements).toBeUndefined();
    expect(changed?.config.note).toBeUndefined();
    expect((await getStudioLine(anna, other.lineId))?.config.measurements?.bust).toBe(136);
  });

  it("will not edit, or read, another shopper's line", async () => {
    const mine = await saveStudioLine(anna, input());
    if (!mine.ok) throw new Error("setup failed");
    expect(await getStudioLine(ben, mine.lineId)).toBeNull();
    expect(await saveStudioLine(ben, input({ lineId: mine.lineId }))).toEqual({ ok: false, reason: "not_found" });
  });

  it("uses a saved profile only if it is the shopper's own, and records its version", async () => {
    const saved = await saveStudioLine(anna, input({ saveAs: "Mine" }));
    if (!saved.ok) throw new Error("setup failed");
    const [profile] = await listProfiles(anna);
    expect(profile).toMatchObject({ label: "Mine", version: 1 });
    expect(await listProfiles(ben)).not.toContainEqual(expect.objectContaining({ id: profile.id }));

    const reused = await saveStudioLine(anna, input({ measurements: null, profileId: profile.id }));
    expect(reused.ok).toBe(true);
    if (reused.ok) expect((await getStudioLine(anna, reused.lineId))?.config.profile).toEqual({ id: profile.id, version: 1 });
    expect(await saveStudioLine(ben, input({ measurements: null, profileId: profile.id }))).toEqual({ ok: false, reason: "profile" });
  });

  it("refuses a design the product does not offer", async () => {
    expect(await saveStudioLine(anna, input({ stitching: { ...saree.stitching, designs: "Not a real design" } }))).toMatchObject({ ok: false, reason: "invalid" });
    expect(await saveStudioLine(anna, input({ sku: "NO-SUCH-SKU" }))).toEqual({ ok: false, reason: "unavailable" });
  });
});
