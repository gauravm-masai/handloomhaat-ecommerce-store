import { describe, expect, it } from "vitest";
import { addYears, canonicalEmail, istDate, parseBirthDate, passwordProblem, safeReturnPath } from "@/modules/auth/rules";

describe("password rules", () => {
  it("needs eight characters", () => {
    expect(passwordProblem("Ab1!xyz")).toBe("short");
    expect(passwordProblem("Ab1!xyz9")).toBeNull();
  });
  it("refuses common passwords whatever the capitals", () => {
    expect(passwordProblem("Password123")).toBe("common");
    expect(passwordProblem("12345678")).toBe("common");
    expect(passwordProblem("aaaaaaaaaa")).toBe("common");
  });
  it("refuses an absurdly long one", () => {
    expect(passwordProblem("x1".repeat(100))).toBe("long");
  });
});

describe("return destinations", () => {
  it("keeps allowed same-site paths with their query", () => {
    expect(safeReturnPath("/products/aruna?variant=ABC")).toBe("/products/aruna?variant=ABC");
    expect(safeReturnPath("/cart")).toBe("/cart");
    expect(safeReturnPath("/account/orders/123/invoice")).toBe("/account/orders/123/invoice");
    expect(safeReturnPath("/")).toBe("/");
  });
  it("sends everything else to My Account", () => {
    for (const bad of [undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "/login", "/staff/orders", "/products/../x\n", "javascript:alert(1)", "/cartoon"]) {
      expect(safeReturnPath(bad)).toBe("/account");
    }
  });
});

describe("dates and emails", () => {
  it("lower-cases and trims an email", () => expect(canonicalEmail("  Asha@Example.COM ")).toBe("asha@example.com"));
  it("reads a birth date and rejects bad and future ones", () => {
    expect(parseBirthDate("1990-02-28", "2026-12-15").ok).toBe(true);
    expect(parseBirthDate("1990-02-30", "2026-12-15")).toEqual({ ok: false, problem: "invalid" });
    expect(parseBirthDate("15/12/1990", "2026-12-15")).toEqual({ ok: false, problem: "invalid" });
    expect(parseBirthDate("1850-01-01", "2026-12-15")).toEqual({ ok: false, problem: "invalid" });
    expect(parseBirthDate("2026-12-16", "2026-12-15")).toEqual({ ok: false, problem: "future" });
    expect(parseBirthDate("2026-12-15", "2026-12-15").ok).toBe(true);
  });
  it("works out the calendar day in India, not UTC", () => {
    expect(istDate(new Date("2026-12-15T20:00:00Z"))).toBe("2026-12-16");
  });
  it("adds years, moving 29 February to 1 March in a common year", () => {
    expect(addYears("2026-12-16", 8).toISOString().slice(0, 10)).toBe("2034-12-16");
    expect(addYears("2028-02-29", 1).toISOString().slice(0, 10)).toBe("2029-03-01");
  });
});

describe("why a shopper is asked to sign in", () => {
  it("follows where they were going", async () => {
    const { signInReason } = await import("@/modules/auth/rules");
    expect(signInReason("/cart")).toBe("bag");
    expect(signInReason("/account/wishlist")).toBe("wishlist");
    expect(signInReason("/account/orders/123/invoice")).toBe("orders");
    expect(signInReason("/account")).toBe("account");
    expect(signInReason("/products/aruna-kanjeevaram/customise?x=1")).toBe("customise");
    expect(signInReason("/stylist")).toBe("stylist");
    expect(signInReason("/products/aruna")).toBeNull();
  });
  it("lets sign-in return to the stylist, try-on, offers and membership", async () => {
    const { safeReturnPath } = await import("@/modules/auth/rules");
    for (const p of ["/stylist", "/try-on", "/offers", "/membership"]) expect(safeReturnPath(p)).toBe(p);
    expect(safeReturnPath("/staff")).toBe("/account");
  });
});
