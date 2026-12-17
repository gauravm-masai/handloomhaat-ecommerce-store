import { describe, expect, it } from "vitest";
import { clickThrough, eventKey } from "@/modules/funnel/campaign-rules";

const visitor = "11111111-1111-4111-8111-111111111111";
const campaign = "22222222-2222-4222-8222-222222222222";

describe("campaign event keys", () => {
  it("count a repeat within the same minute once", () => {
    const at = new Date("2026-12-18T10:00:05Z");
    expect(eventKey(visitor, campaign, "VIEW", at)).toBe(eventKey(visitor, campaign, "VIEW", new Date("2026-12-18T10:00:55Z")));
  });
  it("separate minutes, kinds, campaigns and visitors", () => {
    const at = new Date("2026-12-18T10:00:05Z");
    const base = eventKey(visitor, campaign, "VIEW", at);
    expect(eventKey(visitor, campaign, "VIEW", new Date("2026-12-18T10:01:05Z"))).not.toBe(base);
    expect(eventKey(visitor, campaign, "CLICK", at)).not.toBe(base);
    expect(eventKey(visitor, "33333333-3333-4333-8333-333333333333", "VIEW", at)).not.toBe(base);
    expect(eventKey("44444444-4444-4444-8444-444444444444", campaign, "VIEW", at)).not.toBe(base);
  });
});

describe("clickThrough", () => {
  it("is clicks as a share of views, to one decimal", () => {
    expect(clickThrough(200, 5)).toBe(2.5);
    expect(clickThrough(3, 1)).toBe(33.3);
  });
  it("makes up no rate when nothing was viewed", () => {
    expect(clickThrough(0, 0)).toBeNull();
    expect(clickThrough(0, 4)).toBeNull();
  });
  it("never goes over 100%", () => {
    expect(clickThrough(2, 5)).toBe(100);
  });
});
