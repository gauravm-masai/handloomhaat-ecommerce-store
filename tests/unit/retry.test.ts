import { describe, expect, it, vi } from "vitest";
import { retryTransient } from "@/modules/catalog/import/retry";

const fast = { delayMs: 0 };

describe("retryTransient", () => {
  it("returns at once when the first try works", async () => {
    const work = vi.fn().mockResolvedValue("ok");
    await expect(retryTransient(work, () => true, fast)).resolves.toBe("ok");
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("retries a passing failure and then succeeds", async () => {
    const work = vi.fn().mockRejectedValueOnce(new Error("blip")).mockRejectedValueOnce(new Error("blip")).mockResolvedValue("ok");
    await expect(retryTransient(work, () => true, fast)).resolves.toBe("ok");
    expect(work).toHaveBeenCalledTimes(3);
  });

  it("gives up after the bounded number of attempts", async () => {
    const work = vi.fn().mockRejectedValue(new Error("down"));
    await expect(retryTransient(work, () => true, { ...fast, attempts: 3 })).rejects.toThrow("down");
    expect(work).toHaveBeenCalledTimes(3);
  });

  it("does not retry a refusal", async () => {
    const work = vi.fn().mockRejectedValue(new Error("Bucket not found"));
    await expect(retryTransient(work, () => false, fast)).rejects.toThrow("Bucket not found");
    expect(work).toHaveBeenCalledTimes(1);
  });
});
