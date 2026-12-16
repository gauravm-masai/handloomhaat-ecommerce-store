import { describe, expect, it } from "vitest";
import { needsReview, daysSinceDelivery, lastEligibleDay, needsEvidence, reasonsFor, requestCode, returnBlock, sniffImage, withinWindow } from "@/modules/returns/rules";

// 10 pm on 10 December, India time (16:30 UTC).
const delivered = new Date("2026-12-10T16:30:00Z");
const at = (iso: string) => new Date(iso);

describe("what waits for a person", () => {
  it("is a late claim or a made-to-order piece", () => {
    expect([needsReview(false, false), needsReview(true, false), needsReview(false, true)]).toEqual([false, true, true]);
  });
});

describe("the seven calendar days", () => {
  it("counts India calendar days, not hours", () => {
    // 12:05 am on the 11th is already the next day, though only 95 minutes later.
    expect(daysSinceDelivery(delivered, at("2026-12-10T18:35:00Z"))).toBe(1);
    expect(daysSinceDelivery(delivered, at("2026-12-10T17:00:00Z"))).toBe(0);
  });
  it("includes the final eligible day and refuses the first day after it", () => {
    expect(withinWindow(delivered, at("2026-12-17T16:00:00Z"))).toBe(true); // 17 Dec, 9:30 pm IST: day 7
    expect(withinWindow(delivered, at("2026-12-17T18:29:00Z"))).toBe(true); // 11:59 pm IST, still day 7
    expect(withinWindow(delivered, at("2026-12-17T18:30:00Z"))).toBe(false); // midnight: day 8
  });
  it("names the last day inside that day", () => {
    expect(withinWindow(delivered, lastEligibleDay(delivered))).toBe(true);
  });
});

describe("what blocks a request", () => {
  const now = at("2026-12-12T10:00:00Z");
  it("is nothing for a delivered, uncancelled line without a request", () => {
    expect(returnBlock({ delivered, cancelled: false, hasRequest: false }, now)).toBeNull();
  });
  it("names each reason", () => {
    expect(returnBlock({ delivered: null, cancelled: false, hasRequest: false }, now)).toBe("NOT_DELIVERED");
    expect(returnBlock({ delivered, cancelled: true, hasRequest: false }, now)).toBe("CANCELLED");
    expect(returnBlock({ delivered, cancelled: false, hasRequest: true }, now)).toBe("ACTIVE");
    expect(returnBlock({ delivered, cancelled: false, hasRequest: false }, at("2026-12-20T10:00:00Z"))).toBe("WINDOW_CLOSED");
  });
});

describe("reasons and evidence", () => {
  it("limits a made-to-order piece to damage, a defect or the wrong item", () => {
    expect(reasonsFor(true)).toEqual(["DAMAGED", "DEFECTIVE", "WRONG_ITEM"]);
    expect(reasonsFor(false)).toContain("FIT_PREFERENCE");
  });
  it("asks for a photo for damage and a wrong item", () => {
    expect(needsEvidence("DAMAGED")).toBe(true);
    expect(needsEvidence("WRONG_ITEM")).toBe(true);
    expect(needsEvidence("DEFECTIVE")).toBe(false);
  });
});

describe("photo type", () => {
  it("is judged by the bytes", () => {
    expect(sniffImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImage(Buffer.from("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(sniffImage(Buffer.from("%PDF-1.7 not a picture"))).toBeNull();
    expect(sniffImage(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  });
});

describe("request code", () => {
  it("is short and stable", () => {
    expect(requestCode("3f9a21bc-0000-4000-8000-000000000000")).toBe("RET-3F9A21");
  });
});
