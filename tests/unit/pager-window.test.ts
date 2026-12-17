import { describe, expect, it } from "vitest";
import { pageWindow } from "@/components/staff/ui";

describe("pageWindow", () => {
  it("shows every page when there are few", () => {
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
  });
  it("shortens 25 pages around the current one", () => {
    expect(pageWindow(1, 25)).toEqual([1, 2, null, 25]);
    expect(pageWindow(12, 25)).toEqual([1, null, 11, 12, 13, null, 25]);
    expect(pageWindow(25, 25)).toEqual([1, null, 24, 25]);
  });
  it("does not hide a single page behind a gap", () => {
    expect(pageWindow(4, 25)).toEqual([1, 2, 3, 4, 5, null, 25]);
  });
});
