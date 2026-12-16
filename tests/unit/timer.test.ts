import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/timer/route";
import { recoveryStartAt, startWaitMs } from "@/modules/fulfilment/rules";

vi.mock("server-only", () => ({}));
const work = vi.hoisted(() => vi.fn(async () => ({ orders: 0, steps: 0, failed: 0 })));
vi.mock("@/modules/fulfilment/service", () => ({ advanceDueWork: work }));

const call = (authorization?: string) => POST(new Request("http://test/api/timer", { method: "POST", headers: authorization ? { authorization } : {} }));
afterEach(() => {
  vi.unstubAllEnvs();
  work.mockClear();
});

describe("the timer route", () => {
  it("runs only for the right secret, and never without one set", async () => {
    vi.stubEnv("TIMER_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    vi.stubEnv("TIMER_SECRET", "test-value");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect(work).not.toHaveBeenCalled();
    expect((await call("Bearer test-value")).status).toBe(200);
    expect(work).toHaveBeenCalledOnce();
  });
});

describe("when packing starts", () => {
  const wait = 600_000;
  it("waits only for a mixed order", () => {
    expect([startWaitMs(true, wait), startWaitMs(false, wait)]).toEqual([wait, 0]);
  });

  it("recovers at 23:59 IST, but not inside a mixed order's wait", () => {
    expect(recoveryStartAt(new Date("2026-12-16T15:00:00+05:30"), wait).toISOString()).toBe(new Date("2026-12-16T23:59:00+05:30").toISOString());
    expect(recoveryStartAt(new Date("2026-12-16T23:55:00+05:30"), wait).toISOString()).toBe(new Date("2026-12-17T00:05:00+05:30").toISOString());
  });
});
