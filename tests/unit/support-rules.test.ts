import { describe, expect, it, vi } from "vitest";
import { isVerifiable, redact, orderNumbersIn, priorityFor, sniffAttachment, splitHandoff, ticketCode, wantsHuman } from "@/modules/support/rules";

vi.mock("server-only", () => ({}));
const { answerText } = await import("@/modules/ai/gemini");
const { istDate } = await import("@/modules/ai/quota");

describe("what the assistant may repeat", () => {
  const facts = "ORDER HH-000123\n- Total paid ₹12,000 by UPI.";
  it("is only the amounts and order numbers it was given, and never a link", () => {
    expect(isVerifiable("HH-000123 cost Rs. 12,000 and is on its way.", facts)).toBe(true);
    expect(isVerifiable("You will get ₹500 back.", facts)).toBe(false);
    expect(isVerifiable("That is 500 rupees.", facts)).toBe(false);
    expect(isVerifiable("See HH-000999.", facts)).toBe(false);
    expect(isVerifiable("Visit https://example.com", facts)).toBe(false);
  });
  it("loses email addresses, phone and card numbers, but keeps order numbers and dates", () => {
    expect(redact("a.b@example.com, +91 98765 43210, 4111 1111 1111 1111")).toBe("[email removed], [number removed], [number removed]");
    expect(redact("HH-000123 on 16-12-2026")).toBe("HH-000123 on 16-12-2026");
  });
});

describe("priority", () => {
  it("is high for payment, safety and legal topics, and for those words under any topic", () => {
    expect(priorityFor("PAYMENT", "hello")).toBe("HIGH");
    expect(priorityFor("SAFETY", "hello")).toBe("HIGH");
    expect(priorityFor("LEGAL", "hello")).toBe("HIGH");
    expect(priorityFor("DELIVERY", "I was charged twice")).toBe("HIGH");
    expect(priorityFor("PRODUCT", "the dye gave me a rash")).toBe("HIGH");
    expect(priorityFor("DELIVERY", "where is my parcel")).toBe("NORMAL");
  });
});

describe("handoff", () => {
  it("is wanted for a person, a complaint or a dispute, not for ordinary questions", () => {
    for (const t of ["I want to speak to a human", "this is a complaint", "I will dispute this", "talk to someone"]) expect(wantsHuman(t)).toBe(true);
    for (const t of ["Where is my order?", "How do I wash silk?", "refund status"]) expect(wantsHuman(t)).toBe(false);
  });
  it("is read from the start of the model's answer", () => {
    expect(splitHandoff("[HANDOFF] I will pass this on.")).toEqual({ text: "I will pass this on.", handoff: true });
    expect(splitHandoff("It ships soon.")).toEqual({ text: "It ships soon.", handoff: false });
    expect(splitHandoff("Note [HANDOFF] inside").handoff).toBe(false);
  });
});

describe("order numbers in a question", () => {
  it("finds them however they are written", () => {
    expect(orderNumbersIn("status of HH-000123 and hh45")).toEqual([123, 45]);
    expect(orderNumbersIn("nothing here")).toEqual([]);
  });
});

describe("ticket code and attachments", () => {
  it("pads the number", () => expect(ticketCode(12)).toBe("T-000012"));
  it("judges a file by its bytes", () => {
    expect(sniffAttachment(Buffer.from("%PDF-1.7 ..."))).toBe("application/pdf");
    expect(sniffAttachment(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffAttachment(Buffer.from("MZ executable"))).toBeNull();
    expect(sniffAttachment(Buffer.from("<html><script>"))).toBeNull();
  });
});

describe("the AI reply", () => {
  it("is read from the model's output steps only, not its thoughts", () => {
    const reply = { steps: [{ type: "thought", signature: "x" }, { type: "model_output", content: [{ type: "text", text: "Hello " }, { type: "text", text: "there" }] }] };
    expect(answerText(reply)).toBe("Hello there");
    expect(answerText({ steps: [{ type: "thought" }] })).toBeNull();
    expect(answerText(null)).toBeNull();
    expect(answerText({ error: "x" })).toBeNull();
  });
});

describe("the daily allowance", () => {
  it("renews at midnight India time", () => {
    expect(istDate(new Date("2026-12-16T18:29:00Z")).toISOString()).toBe("2026-12-16T00:00:00.000Z");
    expect(istDate(new Date("2026-12-16T18:31:00Z")).toISOString()).toBe("2026-12-17T00:00:00.000Z");
  });
});
