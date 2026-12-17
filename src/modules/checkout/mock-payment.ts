// The pretend payment screens. Nothing typed here is ever sent to the server or stored:
// the server is only told the method, and the demo panel decides the result.
// No server code in here, so the form and the unit tests use the same rules.

import type { Method } from "./contracts";

/** Fictional banks only. No real bank is named. */
export const DEMO_BANKS = ["Demo Bank of Bharat", "Sample Co-operative Bank", "Fictional National Bank", "Example Small Finance Bank"] as const;

export type MockFields = { upiId: string; cardNumber: string; cardName: string; expiry: string; cvv: string; bank: string };
export const EMPTY_MOCK: MockFields = { upiId: "", cardNumber: "", cardName: "", expiry: "", cvv: "", bank: "" };

/** Details that are plainly fictional, for the "Fill demo details" button. */
export const DEMO_MOCK: MockFields = {
  upiId: "demo.shopper@upi",
  cardNumber: "4111 1111 1111 1111",
  cardName: "Demo Shopper",
  expiry: "12/35",
  cvv: "123",
  bank: DEMO_BANKS[0],
};

/** Card number as the shopper types it: digits only, in groups of four. */
export function formatCardNumber(text: string): string {
  return (text.replace(/\D/g, "").slice(0, 16).match(/.{1,4}/g) ?? []).join(" ");
}

/** Expiry as typed: digits only, with the slash put in after the month. */
export function formatExpiry(text: string): string {
  const digits = text.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

/** The last four digits of a card number, for the review ("Card ending 1111"). */
export const lastFour = (cardNumber: string) => cardNumber.replace(/\D/g, "").slice(-4);

function expiryOk(text: string, now: Date): boolean {
  const match = /^(\d{2})\/(\d{2})$/.exec(text);
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return false;
  // A card is good to the end of its expiry month.
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
}

/**
 * Checks only the fields for the chosen method. Errors are keyed by field name
 * with a short code, which the form turns into words.
 */
export function validateMock(method: Method, f: MockFields, now: Date = new Date()): Record<string, string> {
  const errors: Record<string, string> = {};
  if (method === "UPI") {
    if (f.upiId.trim() === "") errors.upiId = "required";
    else if (!/^[\w.-]{2,}@[a-zA-Z][a-zA-Z0-9]{1,}$/.test(f.upiId.trim())) errors.upiId = "format";
  } else if (method === "CARD") {
    const digits = f.cardNumber.replace(/\D/g, "");
    if (digits === "") errors.cardNumber = "required";
    else if (digits.length !== 16) errors.cardNumber = "format";
    if (f.cardName.trim().length < 2) errors.cardName = "required";
    if (f.expiry.trim() === "") errors.expiry = "required";
    else if (!expiryOk(f.expiry.trim(), now)) errors.expiry = "format";
    if (f.cvv.trim() === "") errors.cvv = "required";
    else if (!/^\d{3}$/.test(f.cvv.trim())) errors.cvv = "format";
  } else if (!(DEMO_BANKS as readonly string[]).includes(f.bank)) {
    errors.bank = "required";
  }
  return errors;
}

/** What the order review says about the chosen method. Never the full card number. */
export function methodDetail(method: Method, f: MockFields): string {
  if (method === "UPI") return f.upiId.trim();
  if (method === "CARD") return f.cardNumber.replace(/\D/g, "").length >= 4 ? `•••• ${lastFour(f.cardNumber)}` : "";
  return f.bank;
}
