import { afterEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";

vi.mock("server-only", () => ({}));

describe("getDb", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("fails clearly when DATABASE_URL is missing", () => {
    vi.stubEnv("DATABASE_URL", "");
    expect(() => getDb()).toThrow("DATABASE_URL is not set");
  });
});
