import { describe, expect, it } from "vitest";
import { cancelBlock, nextStep, stageOf } from "@/modules/fulfilment/rules";

const now = new Date("2026-12-16T10:00:00Z");
const ahead = new Date(now.getTime() + 60_000);
const behind = new Date(now.getTime() - 60_000);
const ready = { customised: false, quantity: 1, cancelledQuantity: 0 };
const open = { status: "PLACED" as const, packingStarted: false, nextDueAt: ahead };

describe("stage", () => {
  it("shows Being made while any made-to-order piece is unfinished, then Ready, then Packing", () => {
    expect(stageOf({ status: "PLACED", packingStarted: false, jobs: [] })).toBe("PLACED");
    expect(stageOf({ status: "PLACED", packingStarted: false, jobs: ["READY", "ASSIGNED"] })).toBe("BEING_MADE");
    expect(stageOf({ status: "PLACED", packingStarted: false, jobs: ["READY"] })).toBe("READY");
    expect(stageOf({ status: "PLACED", packingStarted: true, jobs: ["READY"] })).toBe("PACKING");
    expect(stageOf({ status: "SHIPPED", packingStarted: true, jobs: [] })).toBe("SHIPPED");
    expect(stageOf({ status: "CANCELLED", packingStarted: false, jobs: [] })).toBe("CANCELLED");
  });
});

describe("next step", () => {
  it("goes placed, packing, packed, shipped, delivered and then stops", () => {
    expect(nextStep({ status: "PLACED", packingStarted: false })?.kind).toBe("PACKING_STARTED");
    expect(nextStep({ status: "PLACED", packingStarted: true })?.kind).toBe("PACKED");
    expect(nextStep({ status: "PACKED", packingStarted: true })?.kind).toBe("SHIPPED");
    expect(nextStep({ status: "SHIPPED", packingStarted: true })?.kind).toBe("DELIVERED");
    expect(nextStep({ status: "DELIVERED", packingStarted: true })).toBeNull();
    expect(nextStep({ status: "CANCELLED", packingStarted: false })).toBeNull();
  });
});

describe("cancellation rule", () => {
  it("allows a ready piece before packing, including while a made piece is still being made", () => {
    expect(cancelBlock(open, ready, now)).toBeNull();
    expect(cancelBlock({ ...open, nextDueAt: null }, ready, now)).toBeNull();
  });
  it("never allows a made-to-order piece", () => {
    expect(cancelBlock(open, { ...ready, customised: true }, now)).toBe("CUSTOMISED");
  });
  it("refuses once packing is due, even if the timer has not recorded it yet", () => {
    expect(cancelBlock({ ...open, nextDueAt: behind }, ready, now)).toBe("PACKING");
    expect(cancelBlock({ ...open, nextDueAt: now }, ready, now)).toBe("PACKING");
  });
  it("refuses after packing started or shipping moved on", () => {
    expect(cancelBlock({ ...open, packingStarted: true }, ready, now)).toBe("PACKING");
    expect(cancelBlock({ ...open, status: "SHIPPED" }, ready, now)).toBe("PACKING");
  });
  it("reports a line that is already cancelled", () => {
    expect(cancelBlock(open, { ...ready, cancelledQuantity: 1 }, now)).toBe("CANCELLED");
  });
});
