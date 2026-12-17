import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { lookupLocation } = await import("@/modules/location/service");

const reply = { address: { country_code: "in", city: "Chennai", state: "Tamil Nadu", postcode: "600001" } };

describe("lookupLocation", () => {
  it("sends one rounded request and returns the place", async () => {
    const urls: string[] = [];
    const result = await lookupLocation("a", { lat: 13.0827123, lon: 80.2707123 }, { now: 1_000_000, fetchJson: async (u) => (urls.push(u), reply) });
    expect(result).toEqual({ kind: "found", place: { city: "Chennai", state: "Tamil Nadu", pincode: "600001" } });
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("lat=13.0827&lon=80.2707");
  });

  it("refuses bad or foreign coordinates without calling out", async () => {
    const fetchJson = vi.fn();
    expect((await lookupLocation("b", { lat: 51, lon: 0 }, { fetchJson })).kind).toBe("invalid");
    expect((await lookupLocation("b", "nonsense", { fetchJson })).kind).toBe("invalid");
    expect(fetchJson).not.toHaveBeenCalled();
  });

  it("makes a shopper wait between tries, and says so when the service fails", async () => {
    const ok = async () => reply;
    expect((await lookupLocation("c", { lat: 13, lon: 80 }, { now: 5_000_000, fetchJson: ok })).kind).toBe("found");
    expect((await lookupLocation("c", { lat: 13, lon: 80 }, { now: 5_000_500, fetchJson: ok })).kind).toBe("busy");
    const down = async () => {
      throw new Error("down");
    };
    expect((await lookupLocation("c", { lat: 13, lon: 80 }, { now: 5_010_000, fetchJson: down })).kind).toBe("unavailable");
    expect((await lookupLocation("d", { lat: 13, lon: 80 }, { now: 5_010_000, fetchJson: async () => ({ error: "none" }) })).kind).toBe("outside");
  });
});
