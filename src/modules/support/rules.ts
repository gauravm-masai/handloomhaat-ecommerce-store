// Support rules as plain functions, so they can be tested without a database or the AI.

export const TOPICS = ["DELIVERY", "PRODUCT", "RETURN", "PAYMENT", "SAFETY", "LEGAL", "GENERAL"] as const;
export type Topic = (typeof TOPICS)[number];

/** Payment, safety and legal issues are high priority, whatever the customer picked, when the words say so. */
const HIGH_WORDS = /\b(charged twice|double charge[d]?|payment|paid twice|unauthori[sz]ed|fraud|safety|unsafe|allerg|rash|injur|burn|legal|lawyer|court|consumer forum)\b/i;
export const priorityFor = (topic: Topic, text: string): "HIGH" | "NORMAL" =>
  topic === "PAYMENT" || topic === "SAFETY" || topic === "LEGAL" || HIGH_WORDS.test(text) ? "HIGH" : "NORMAL";

/** Complaints, a request for a person and restricted decisions go to Human Support first. They never reach the AI. */
const HANDOFF_WORDS = /\b(complain\w*|human|person|executive|manager|dispute\w*|legal|lawyer|safety|charged twice|speak to someone|talk to someone)\b/i;
export const wantsHuman = (text: string) => HANDOFF_WORDS.test(text);

/** Any order number in the text, as written by the customer. */
export const orderNumbersIn = (text: string) => [...text.matchAll(/\bHH-?(\d{1,8})\b/gi)].map((m) => Number(m[1]));

/** The model is asked to start with this when it cannot answer from the facts it was given. */
export const HANDOFF_TOKEN = "[HANDOFF]";
export function splitHandoff(answer: string): { text: string; handoff: boolean } {
  const trimmed = answer.trim();
  return trimmed.startsWith(HANDOFF_TOKEN) ? { text: trimmed.slice(HANDOFF_TOKEN.length).trim(), handoff: true } : { text: trimmed, handoff: false };
}

export const ticketCode = (n: number) => `T-${String(n).padStart(6, "0")}`;

/** "T-000012", "t12" → 12. Null when the words are not a ticket number. */
export const ticketNumberFrom = (text: string) => {
  const found = /^T-?(\d{1,9})$/i.exec(text.trim());
  return found ? Number(found[1]) : null;
};
export const orderNumberFrom = (text: string) => {
  const found = /^HH-?(\d{1,9})$/i.exec(text.trim());
  return found ? Number(found[1]) : null;
};

/** Why a case is with a person, read from what was saved with it. */
export function handoffReason(category: Topic, priority: "HIGH" | "NORMAL", askedForPerson: boolean): string {
  if (category === "PAYMENT") return "Payment complaint";
  if (category === "SAFETY") return "Safety complaint";
  if (category === "LEGAL") return "Legal complaint";
  if (priority === "HIGH") return "Payment, safety or legal wording in the message";
  return askedForPerson ? "Customer asked for a person" : "Complaint or follow-up for a person to decide";
}

export const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;

/** A support attachment: a real JPEG, PNG or WebP picture, or a PDF, judged by its first bytes. */
export function sniffAttachment(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | "application/pdf" | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 5 && ascii(0, 5) === "%PDF-") return "application/pdf";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}
