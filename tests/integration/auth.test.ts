// Shopper accounts against the development database: sign-in, the ten-failure pause,
// registration, reset links and closing an account. It makes its own shoppers and removes them.
import { existsSync } from "node:fs";
import { afterAll, describe, expect, it, vi } from "vitest";
import { purgeShopper } from "../support/db";
import { getDb } from "@/lib/db";
import { addLine } from "@/modules/cart/service";
import { confirmCheckout, reviewCheckout } from "@/modules/checkout/service";
import { closeAccount, register, requestPasswordReset, resetPassword, signIn } from "@/modules/auth/service";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

// Password hashing is deliberately slow, and some tests sign in many times.
vi.setConfig({ testTimeout: 60_000 });

const db = getDb();
// The database requires both dates on a closed account.
const CLOSED = { status: "DEACTIVATED", deactivatedAt: new Date(), eraseAfter: new Date("2034-12-16") } as const;
const stamp = Date.now();
const emails: string[] = [];
const email = (name: string) => {
  const e = `${name}.${stamp}@auth-test.invalid`;
  emails.push(e);
  return e;
};
const headers = () => new Headers({ "user-agent": "vitest" });
const GOOD = "Weave-Silk-2026";
const sheet = (e: string, over: Record<string, string> = {}) => ({ name: "Asha Rao", email: e, birthDate: "1990-04-12", password: GOOD, confirm: GOOD, ...over });
const customerOf = (e: string) => db.customer.findUniqueOrThrow({ where: { email: e.toLowerCase() } });
const resetLinkFor = async (e: string) => {
  const mail = await db.mailMessage.findFirstOrThrow({ where: { recipient: e.toLowerCase(), template: "password-reset" }, orderBy: { createdAt: "desc" } });
  return /token=([\w-]+)/.exec(mail.body)![1];
};

afterAll(async () => {
  const ids = (await db.customer.findMany({ where: { email: { in: emails } }, select: { id: true } })).map((c) => c.id);
  for (const id of ids) await purgeShopper(db, id);
  await db.customerVerification.deleteMany({ where: { value: { in: ids } } });
  await db.mailMessage.deleteMany({ where: { recipient: { in: emails } } });
  await db.customer.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

describe("registration", () => {
  it("creates the account, hashes the password and signs the shopper in", async () => {
    const e = email("new");
    expect(await register(sheet(e), headers())).toEqual({ ok: true });
    const c = await customerOf(e);
    expect(c.status).toBe("ACTIVE");
    expect(c.birthDate.toISOString().slice(0, 10)).toBe("1990-04-12");
    const account = await db.customerAccount.findFirstOrThrow({ where: { userId: c.id } });
    expect(account.password).toBeTruthy();
    expect(account.password).not.toContain(GOOD);
    expect(await db.customerSession.count({ where: { userId: c.id } })).toBe(1);
  });

  it("sends one welcome message to the outbox, with no link, and none when registration fails", async () => {
    const e = email("welcome");
    expect(await register(sheet(e), headers())).toEqual({ ok: true });
    const mail = await db.mailMessage.findMany({ where: { recipient: e.toLowerCase(), template: "welcome" } });
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toBe("Welcome to HandloomHaat");
    expect(mail[0].body).toContain("Asha Rao");
    expect(mail[0].body).not.toMatch(/https?:\/\/|token=/i);
    // A refused repeat adds nothing.
    expect(await register(sheet(e), headers())).toEqual({ ok: false, problems: { email: "taken" } });
    expect(await db.mailMessage.count({ where: { recipient: e.toLowerCase(), template: "welcome" } })).toBe(1);
    const bad = email("welcomebad");
    await register(sheet(bad, { confirm: "different" }), headers());
    expect(await db.mailMessage.count({ where: { recipient: bad.toLowerCase() } })).toBe(0);
  });

  it("names each problem and creates nothing", async () => {
    const e = email("bad");
    const r = await register(sheet(e, { password: "password123", confirm: "different", birthDate: "2999-01-01", name: " " }), headers());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toMatchObject({ name: "name", birthDate: "birthDate.future", password: "password.common" });
    expect(await db.customer.count({ where: { email: e } })).toBe(0);
    const mismatch = await register(sheet(e, { confirm: "Other-Pass-2026" }), headers());
    expect(mismatch).toEqual({ ok: false, problems: { confirm: "confirm" } });
    const shortOne = await register(sheet(e, { password: "Ab1", confirm: "Ab1" }), headers());
    expect(shortOne).toMatchObject({ ok: false, problems: { password: "password.short" } });
  });

  it("refuses an email that has an account, whatever its capitals, and one that was closed", async () => {
    const e = email("dup");
    await register(sheet(e), headers());
    expect(await register(sheet(e.toUpperCase()), headers())).toEqual({ ok: false, problems: { email: "taken" } });
    await db.customer.update({ where: { email: e }, data: CLOSED });
    expect(await register(sheet(e), headers())).toEqual({ ok: false, problems: { email: "taken" } });
  });

  it("lets only one of two simultaneous sign-ups for one email through", async () => {
    const e = email("race");
    const results = await Promise.all([register(sheet(e), headers()), register(sheet(e), headers())]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.customer.count({ where: { email: e } })).toBe(1);
  });
});

describe("sign in and the pause", () => {
  it("gives the same failure for a wrong password, a stranger and a closed account", async () => {
    const e = email("login");
    await register(sheet(e), headers());
    expect(await signIn({ email: e, password: GOOD }, headers())).toEqual({ ok: true });
    const wrong = await signIn({ email: e, password: "Wrong-Pass-1" }, headers());
    const stranger = await signIn({ email: email("nobody"), password: GOOD }, headers());
    expect(wrong).toEqual({ ok: false });
    expect(stranger).toEqual(wrong);
    await db.customer.update({ where: { email: e }, data: CLOSED });
    expect(await signIn({ email: e, password: GOOD }, headers())).toEqual(wrong);
  });

  it("pauses after ten failures in a row, even for the right password, then lets in after fifteen minutes", async () => {
    const e = email("lock");
    await register(sheet(e), headers());
    const t0 = new Date("2026-12-16T10:00:00Z");
    for (let i = 0; i < 9; i++) await signIn({ email: e, password: "Wrong-Pass-1" }, headers(), t0);
    // The ninth failure does not pause yet: the right password still works and clears the count.
    expect(await signIn({ email: e, password: GOOD }, headers(), t0)).toEqual({ ok: true });
    expect((await customerOf(e)).failedSignInCount).toBe(0);

    for (let i = 0; i < 10; i++) await signIn({ email: e, password: "Wrong-Pass-1" }, headers(), t0);
    expect((await customerOf(e)).lockedUntil).toEqual(new Date("2026-12-16T10:15:00Z"));
    expect(await signIn({ email: e, password: GOOD }, headers(), new Date("2026-12-16T10:14:00Z"))).toEqual({ ok: false });
    expect(await signIn({ email: e, password: GOOD }, headers(), new Date("2026-12-16T10:16:00Z"))).toEqual({ ok: true });
  });
});

describe("password reset", () => {
  it("sends a link only to the outbox, and says nothing for an unknown email", async () => {
    const e = email("reset");
    await register(sheet(e), headers());
    await requestPasswordReset(e);
    await requestPasswordReset(email("ghost"));
    expect(await db.mailMessage.count({ where: { recipient: e, template: "password-reset" } })).toBe(1);
    expect(await db.mailMessage.count({ where: { recipient: { startsWith: "ghost." }, template: "password-reset" } })).toBe(0);
    const token = await resetLinkFor(e);
    // Only a fingerprint is stored, never the token itself.
    expect(await db.customerVerification.count({ where: { identifier: { contains: token } } })).toBe(0);
  });

  it("works once, changes the password, ends every session and rejects replay", async () => {
    const e = email("once");
    await register(sheet(e), headers());
    await requestPasswordReset(e);
    const token = await resetLinkFor(e);
    const NEW = "Fresh-Kota-2027";
    expect(await resetPassword({ token, password: NEW, confirm: NEW })).toEqual({ ok: true });
    expect(await db.customerSession.count({ where: { userId: (await customerOf(e)).id } })).toBe(0);
    expect(await signIn({ email: e, password: GOOD }, headers())).toEqual({ ok: false });
    expect(await signIn({ email: e, password: NEW }, headers())).toEqual({ ok: true });
    expect(await resetPassword({ token, password: "Another-One-2028", confirm: "Another-One-2028" })).toEqual({ ok: false, reason: "link" });
  });

  it("expires after thirty minutes and a newer link cancels the older one", async () => {
    const e = email("expire");
    await register(sheet(e), headers());
    const t0 = new Date("2026-12-16T09:00:00Z");
    await requestPasswordReset(e, t0);
    const first = await resetLinkFor(e);
    const NEW = "Fresh-Kota-2027";
    expect(await resetPassword({ token: first, password: NEW, confirm: NEW }, new Date("2026-12-16T09:31:00Z"))).toEqual({ ok: false, reason: "link" });

    await requestPasswordReset(e, t0);
    await db.mailMessage.updateMany({ where: { recipient: e, template: "password-reset" }, data: {} });
    await requestPasswordReset(e, t0);
    const newest = await resetLinkFor(e);
    expect(newest).not.toBe(first);
    expect(await resetPassword({ token: first, password: NEW, confirm: NEW }, new Date("2026-12-16T09:05:00Z"))).toEqual({ ok: false, reason: "link" });
    expect(await resetPassword({ token: newest, password: NEW, confirm: NEW }, new Date("2026-12-16T09:29:00Z"))).toEqual({ ok: true });
  });

  it("lets only one of two simultaneous uses of a link win, and checks the new password", async () => {
    const e = email("both");
    await register(sheet(e), headers());
    await requestPasswordReset(e);
    const token = await resetLinkFor(e);
    expect(await resetPassword({ token, password: "password123", confirm: "password123" })).toEqual({ ok: false, reason: "password.common" });
    expect(await resetPassword({ token, password: "Fresh-Kota-2027", confirm: "Nope-Nope-2027" })).toEqual({ ok: false, reason: "confirm" });
    const both = await Promise.all(["Fresh-Kota-2027", "Other-Kota-2028"].map((p) => resetPassword({ token, password: p, confirm: p })));
    expect(both.filter((r) => r.ok)).toHaveLength(1);
  });

  it("clears a pause", async () => {
    const e = email("unlock");
    await register(sheet(e), headers());
    await db.customer.update({ where: { email: e }, data: { lockedUntil: new Date(Date.now() + 600_000), failedSignInCount: 3 } });
    await requestPasswordReset(e);
    await resetPassword({ token: await resetLinkFor(e), password: "Fresh-Kota-2027", confirm: "Fresh-Kota-2027" });
    expect(await customerOf(e)).toMatchObject({ failedSignInCount: 0, lockedUntil: null });
  });
});

describe("closing an account", () => {
  it("needs the right password and the confirmation", async () => {
    const e = email("close1");
    await register(sheet(e), headers());
    const id = (await customerOf(e)).id;
    expect(await closeAccount(id, { password: "Wrong-Pass-1", confirmed: true })).toEqual({ ok: false, reason: "password" });
    expect(await closeAccount(id, { password: GOOD, confirmed: false })).toEqual({ ok: false, reason: "confirm" });
    expect((await customerOf(e)).status).toBe("ACTIVE");
  });

  it("deactivates, ends sessions, sets the erase date eight years on and keeps the email taken", async () => {
    const e = email("close2");
    await register(sheet(e), headers());
    const id = (await customerOf(e)).id;
    const now = new Date("2026-12-15T20:00:00Z"); // 16 December in India
    expect(await closeAccount(id, { password: GOOD, confirmed: true }, now)).toEqual({ ok: true });
    const c = await customerOf(e);
    expect(c.status).toBe("DEACTIVATED");
    expect(c.deactivatedAt).toEqual(now);
    expect(c.eraseAfter?.toISOString().slice(0, 10)).toBe("2034-12-16");
    expect(await db.customerSession.count({ where: { userId: id } })).toBe(0);
    expect(await signIn({ email: e, password: GOOD }, headers())).toEqual({ ok: false });
    expect(await register(sheet(e), headers())).toEqual({ ok: false, problems: { email: "taken" } });
  });

  it("is refused while an order is on its way, and allowed once it is delivered", async () => {
    const e = email("close3");
    await register(sheet(e), headers());
    const id = (await customerOf(e)).id;
    // A real order, made through the bag and checkout code.
    const product = await db.product.findFirstOrThrow({
      where: { status: "PUBLISHED", memberOnly: false, weaverId: { not: null }, variants: { some: { active: true, size: "" } } },
      include: { variants: { where: { active: true, size: "" }, take: 1 } },
    });
    await addLine(id, { slug: product.slug, sku: product.variants[0].sku, stitching: null, customColour: null, quantity: 1 });
    const address = { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };
    const review = await reviewCheckout(id, { addressId: null, address, saveAddress: false, billing: null, gift: { wrap: false, message: "", hidePrices: false }, measurements: {} });
    if (!review.ok) throw new Error("review failed");
    const paid = await confirmCheckout(id, { attemptId: review.attemptId, reference: `auth-test-${stamp}`, method: "UPI", outcome: "SUCCESS" });
    expect(paid.kind).toBe("confirmed");

    expect(await closeAccount(id, { password: GOOD, confirmed: true })).toEqual({ ok: false, reason: "open-orders" });
    expect((await customerOf(e)).status).toBe("ACTIVE");

    await db.order.updateMany({ where: { customerId: id }, data: { status: "DELIVERED" } });
    expect(await closeAccount(id, { password: GOOD, confirmed: true })).toEqual({ ok: true });
    // The order is kept for sales and finance.
    expect(await db.order.count({ where: { customerId: id } })).toBe(1);
  });
});
