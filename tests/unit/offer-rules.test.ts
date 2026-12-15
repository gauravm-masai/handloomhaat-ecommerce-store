import { describe, expect, it } from "vitest";
import { normaliseCode, unavailableReason, type OfferFacts } from "@/modules/offers/rules";

const now = new Date("2026-12-10T06:00:00Z");
const facts = (over: Partial<OfferFacts> = {}): OfferFacts => ({
  active: true,
  startsAt: new Date("2026-12-01T00:00:00Z"),
  endsAt: new Date("2026-12-31T00:00:00Z"),
  audience: "EVERYONE",
  minTier: null,
  totalLimit: null,
  perCustomerLimit: null,
  campaign: null,
  ...over,
});
const guest = { signedIn: false, tier: null } as const;
const none = { usedTotal: 0, usedByCustomer: 0 };

describe("when an offer can be used", () => {
  it("is open to everyone inside its dates", () => {
    expect(unavailableReason(facts(), guest, none, now)).toBeNull();
  });

  it("is refused before it starts and from the moment it ends", () => {
    expect(unavailableReason(facts({ startsAt: new Date("2026-12-11T00:00:00Z") }), guest, none, now)).toBe("NOT_STARTED");
    expect(unavailableReason(facts({ endsAt: now }), guest, none, now)).toBe("EXPIRED");
  });

  it("follows its campaign: paused hides it, and the campaign's dates also bound it", () => {
    expect(unavailableReason(facts({ campaign: { paused: true, startsAt: new Date(0), endsAt: new Date("2030-01-01") } }), guest, none, now)).toBe("INVALID");
    expect(unavailableReason(facts({ campaign: { paused: false, startsAt: new Date(0), endsAt: new Date("2026-12-05T00:00:00Z") } }), guest, none, now)).toBe("EXPIRED");
  });

  it("needs sign-in, then membership, then a tier", () => {
    expect(unavailableReason(facts({ audience: "SIGNED_IN" }), guest, none, now)).toBe("SIGN_IN");
    expect(unavailableReason(facts({ audience: "SIGNED_IN" }), { signedIn: true, tier: null }, none, now)).toBeNull();
    expect(unavailableReason(facts({ audience: "MEMBERS" }), guest, none, now)).toBe("SIGN_IN");
    expect(unavailableReason(facts({ audience: "MEMBERS" }), { signedIn: true, tier: null }, none, now)).toBe("MEMBERS_ONLY");
    expect(unavailableReason(facts({ audience: "MEMBERS" }), { signedIn: true, tier: "SILVER" }, none, now)).toBeNull();
    const gold = facts({ audience: "MEMBERS", minTier: "GOLD" });
    expect(unavailableReason(gold, { signedIn: true, tier: "SILVER" }, none, now)).toBe("TIER");
    expect(unavailableReason(gold, { signedIn: true, tier: "GOLD" }, none, now)).toBeNull();
    expect(unavailableReason(gold, { signedIn: true, tier: "PLATINUM" }, none, now)).toBeNull();
  });

  it("stops at its total and per-customer limits", () => {
    expect(unavailableReason(facts({ totalLimit: 10 }), guest, { usedTotal: 9, usedByCustomer: 0 }, now)).toBeNull();
    expect(unavailableReason(facts({ totalLimit: 10 }), guest, { usedTotal: 10, usedByCustomer: 0 }, now)).toBe("EXHAUSTED");
    expect(unavailableReason(facts({ perCustomerLimit: 1 }), guest, { usedTotal: 3, usedByCustomer: 1 }, now)).toBe("USED");
  });

  it("reads typed codes loosely", () => {
    expect(normaliseCode("  weave 10 ")).toBe("WEAVE10");
  });
});
