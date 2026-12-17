import { describe, expect, it } from "vitest";
import { addressInput, cleanProfileName, consentChanges, quartersToInches, sameName } from "@/modules/account/rules";

const good = { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Lake Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };

describe("account addresses", () => {
  it("accepts the same address the checkout accepts", () => {
    expect(addressInput.safeParse(good).success).toBe(true);
  });
  it("names the field that is wrong", () => {
    const bad = addressInput.safeParse({ ...good, phone: "12345", pincode: "12" });
    expect(bad.success).toBe(false);
    const fields = bad.success ? [] : bad.error.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["phone", "pincode"]));
  });
});

describe("measurement profile names", () => {
  it("tidies spaces and limits the length", () => {
    expect(cleanProfileName("  Asha   Rao ")).toBe("Asha Rao");
    expect(cleanProfileName("   ")).toBeNull();
    expect(cleanProfileName("x".repeat(61))).toBeNull();
  });
  it("treats names that differ only by case or spacing as the same", () => {
    expect(sameName("Asha Rao", " asha  RAO")).toBe(true);
    expect(sameName("Asha", "Meera")).toBe(false);
  });
  it("shows quarter-inches as inches", () => {
    expect(quartersToInches(145)).toBe("36.25");
    expect(quartersToInches(144)).toBe("36");
  });
});

describe("consent changes", () => {
  it("flags only the choice that flipped", () => {
    const before = { marketing: false, ai: true, tryOn: false };
    expect(consentChanges(before, { marketing: true, ai: true, tryOn: false })).toEqual({ marketing: true, ai: false, tryOn: false });
    expect(consentChanges(before, { marketing: false, ai: false, tryOn: false })).toEqual({ marketing: false, ai: true, tryOn: false });
  });
});
