import { describe, expect, it } from "vitest";
import { DEMO_MOCK, EMPTY_MOCK, formatCardNumber, formatExpiry, methodDetail, validateMock } from "@/modules/checkout/mock-payment";

const now = new Date("2026-12-17T10:00:00Z");

describe("the pretend payment screens", () => {
  it("accepts the demo details for every method", () => {
    for (const method of ["UPI", "CARD", "NET_BANKING"] as const) expect(validateMock(method, DEMO_MOCK, now)).toEqual({});
  });

  it("asks only for the chosen method's fields", () => {
    expect(validateMock("UPI", EMPTY_MOCK, now)).toEqual({ upiId: "required" });
    expect(validateMock("NET_BANKING", EMPTY_MOCK, now)).toEqual({ bank: "required" });
    expect(Object.keys(validateMock("CARD", EMPTY_MOCK, now)).sort()).toEqual(["cardName", "cardNumber", "cvv", "expiry"]);
  });

  it("names what is wrong with a UPI ID, a card and a bank", () => {
    expect(validateMock("UPI", { ...DEMO_MOCK, upiId: "no-at-sign" }, now)).toEqual({ upiId: "format" });
    const card = validateMock("CARD", { ...DEMO_MOCK, cardNumber: "4111 1111", expiry: "13/30", cvv: "12" }, now);
    expect(card).toEqual({ cardNumber: "format", expiry: "format", cvv: "format" });
    expect(validateMock("NET_BANKING", { ...DEMO_MOCK, bank: "Some Real Bank" }, now)).toEqual({ bank: "required" });
  });

  it("refuses a card that has expired, but not one expiring this month", () => {
    expect(validateMock("CARD", { ...DEMO_MOCK, expiry: "11/26" }, now)).toEqual({ expiry: "format" });
    expect(validateMock("CARD", { ...DEMO_MOCK, expiry: "12/26" }, now)).toEqual({});
  });

  it("formats as the shopper types", () => {
    expect(formatCardNumber("41111111abc11111111")).toBe("4111 1111 1111 1111");
    expect(formatExpiry("1235")).toBe("12/35");
    expect(formatExpiry("1")).toBe("1");
  });

  it("never shows a whole card number in the review", () => {
    expect(methodDetail("CARD", DEMO_MOCK)).toBe("•••• 1111");
    expect(methodDetail("UPI", DEMO_MOCK)).toBe("demo.shopper@upi");
  });
});
