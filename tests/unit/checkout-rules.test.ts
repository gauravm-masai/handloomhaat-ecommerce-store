import { describe, expect, it } from "vitest";
import { checkMeasurements, parseQuarterInches, validateCheckout } from "@/modules/checkout/contracts";
import { includedTaxPaise, shareInRupees } from "@/modules/checkout/tax";

describe("included GST", () => {
  it("takes 18/118 of a GST-inclusive total, to the nearest rupee", () => {
    expect(includedTaxPaise(11_800, 1800)).toBe(1_800); // ₹118 -> ₹18
    expect(includedTaxPaise(118_000, 1800)).toBe(18_000); // ₹1,180 -> ₹180
    expect(includedTaxPaise(100_000, 1800)).toBe(15_300); // ₹1,000 -> ₹152.54, ₹153
    expect(includedTaxPaise(2_284_900, 1800)).toBe(348_500); // the ₹22,849 basket -> ₹3,485.4, ₹3,485
  });
  it("is zero at a 0% rate", () => {
    expect(includedTaxPaise(50_000, 0)).toBe(0);
  });
});

describe("shareInRupees", () => {
  it("shares in proportion and always adds back to the amount", () => {
    const parts = shareInRupees(1_000_000, [3, 3, 3]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1_000_000);
    expect(parts).toEqual([333_400, 333_300, 333_300]); // the leftover rupee goes to the first line
  });
  it("handles a single line and no weight", () => {
    expect(shareInRupees(34_800, [5])).toEqual([34_800]);
    expect(shareInRupees(34_800, [0, 0])).toEqual([0, 0]);
  });
});

describe("quarter inches", () => {
  it("reads exact quarter steps only", () => {
    expect(parseQuarterInches("36")).toBe(144);
    expect(parseQuarterInches("36.25")).toBe(145);
    expect(parseQuarterInches("36.5")).toBe(146);
    expect(parseQuarterInches("36.75")).toBe(147);
    for (const bad of ["36.1", "36.30", "abc", "", "-4", "36.", "1e1", "123"]) expect(parseQuarterInches(bad)).toBeNull();
  });
});

const good = { bust: "36", underbust: "32", waist: "30", shoulder: "14", armhole: "16", sleeveLength: "10", upperArm: "12", frontNeckDepth: "6", backNeckDepth: "7", blouseLength: "15" };

describe("checkMeasurements", () => {
  it("accepts a full set and returns quarter-inches", () => {
    const r = checkMeasurements(good, false);
    expect(r.ok && r.quarters.bust).toBe(144);
  });
  it("needs every field, in range", () => {
    const r = checkMeasurements({ ...good, bust: "", waist: "60", shoulder: "13.1" }, false);
    expect(r).toEqual({ ok: false, errors: { bust: "required", waist: "range", shoulder: "format" } });
  });
  it("blocks an underbust larger than the bust", () => {
    expect(checkMeasurements({ ...good, underbust: "37" }, false)).toEqual({ ok: false, errors: { underbust: "underbust" } });
  });
  it("does not ask for sleeve fields on a sleeveless blouse", () => {
    const rest = Object.fromEntries(Object.entries(good).filter(([key]) => key !== "sleeveLength" && key !== "upperArm"));
    expect(checkMeasurements(rest, true).ok).toBe(true);
    expect(checkMeasurements(rest, false).ok).toBe(false);
  });
});

const address = { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };
const form = (over: object = {}) => ({ addressId: null, address, saveAddress: true, billing: null, gift: { wrap: false, message: "", hidePrices: false }, measurements: {}, ...over });

describe("validateCheckout", () => {
  it("accepts a new address with nothing to measure", () => {
    expect(validateCheckout(form(), []).ok).toBe(true);
  });
  it("names each bad address field", () => {
    const r = validateCheckout(form({ address: { ...address, phone: "12345", pincode: "012345", state: "" } }), []);
    expect(r).toEqual({ ok: false, errors: { "address.phone": "phone", "address.pincode": "pin", "address.state": "required" } });
  });
  it("needs exactly one of a saved address or a new one", () => {
    expect(validateCheckout(form({ address: null }), []).ok).toBe(false);
    expect(validateCheckout(form({ addressId: "11111111-1111-4111-8111-111111111111" }), []).ok).toBe(false);
    expect(validateCheckout(form({ address: null, addressId: "11111111-1111-4111-8111-111111111111" }), []).ok).toBe(true);
  });
  it("asks for measurements for each stitched line, keyed by line", () => {
    const line = "22222222-2222-4222-8222-222222222222";
    const r = validateCheckout(form(), [{ id: line, sleeveless: false }]);
    expect(!r.ok && r.errors[`measure.${line}.bust`]).toBe("required");
    const ok = validateCheckout(form({ measurements: { [line]: good } }), [{ id: line, sleeveless: false }]);
    expect(ok.ok && ok.quarters[line].bust).toBe(144);
  });
  it("drops gift choices that are switched off", () => {
    const r = validateCheckout(form({ gift: { wrap: false, message: "Happy birthday", hidePrices: true } }), []);
    expect(r.ok && r.data.gift).toEqual({ wrap: false, message: "", hidePrices: false });
  });
  it("checks billing the same way", () => {
    const r = validateCheckout(form({ billing: { ...address, pincode: "1" } }), []);
    expect(!r.ok && r.errors["billing.pincode"]).toBe("pin");
  });
});
