// SKU and price rules with no database.
import { describe, expect, it } from "vitest";
import { paiseToRupees, rupeesToPaise, variantProblem, variantSchema } from "@/modules/catalog/staff/variant-rules";

const sku = (code: string, colour = "", size = "", price = "100", active = true) => ({ sku: code, colour, size, price, active });

describe("prices", () => {
  it("become exact paise, and back", () => {
    for (const [text, paise] of [["4250", 425000n], ["4250.5", 425050n], ["0.01", 1n], ["19.99", 1999n]] as const) {
      expect(rupeesToPaise(text), text).toBe(paise);
    }
    expect(paiseToRupees(425050n)).toBe("4250.50");
    expect(paiseToRupees(425000n)).toBe("4250");
  });

  it("are refused when missing, zero, negative or malformed", () => {
    for (const price of ["", "0", "0.00", "-5", "4,250", "1.234", "ten", "1e3"]) {
      expect(variantProblem([sku("A", "", "", price)])?.problem, price).toBe("price");
    }
  });
});

describe("SKUs", () => {
  it("are tidied to one spelling", () => {
    expect(variantSchema.parse({ key: "k", id: null, ...sku(" hh-sar-1 ") }).sku).toBe("HH-SAR-1");
    for (const bad of ["", "A B", "-A", "A/1"]) expect(variantProblem([sku(bad)])?.problem, bad).toBe("sku");
  });

  it("already stored are kept as they are, lower case and dots included", () => {
    const stored = { key: "k", id: "3f0c8c9e-1f55-4d57-9d3a-2a8c2c1f6a10", ...sku("pt1-red.v2") };
    expect(variantSchema.parse(stored).sku).toBe("pt1-red.v2");
    expect(variantProblem([stored])).toBeNull();
  });

  it("are unique, with one colour and size each, blanks included", () => {
    expect(variantProblem([sku("A", "Red"), sku("A", "Blue")])).toEqual({ problem: "duplicate", skus: ["A"] });
    expect(variantProblem([sku("A", "Red", "M"), sku("B", "red", "m")])?.problem).toBe("combo");
    expect(variantProblem([sku("A"), sku("B")])?.problem).toBe("combo");
  });

  it("need an option to choose by when there are several on sale", () => {
    expect(variantProblem([sku("A")])).toBeNull();
    expect(variantProblem([sku("A"), sku("B", "Red")])).toEqual({ problem: "optionless", skus: ["A"] });
    expect(variantProblem([sku("A", "", "", "100", false), sku("B", "Red")])).toBeNull();
  });
});
