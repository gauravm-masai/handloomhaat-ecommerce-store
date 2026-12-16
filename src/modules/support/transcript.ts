import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

// A support chat without a ticket is temporary (PRD-09 GOV-01): nothing is stored.
// The browser holds it and sends it back with each message. The server signs it, so
// what comes back is exactly what was said, to this shopper, about this order.

export const HISTORY_LIMIT = 20;
/** How long a chat can be continued after its last answer. */
export const CHAT_MINUTES = 60;

export const chatProof = z.object({
  orderId: z.uuid().optional(),
  lineId: z.uuid().optional(),
  history: z.array(z.object({ role: z.enum(["CUSTOMER", "ASSISTANT"]), content: z.string().max(2000), at: z.number().int() })).max(HISTORY_LIMIT),
  issuedAt: z.number().int(),
  seal: z.string().length(64),
});
export type ChatProof = z.infer<typeof chatProof>;
type Unsigned = Omit<ChatProof, "seal">;

function sign(customerId: string, chat: Unsigned): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET must be set");
  const body = JSON.stringify(["support-chat", customerId, chat.orderId ?? "", chat.lineId ?? "", chat.issuedAt, chat.history.map((m) => [m.role, m.content, m.at])]);
  return createHmac("sha256", secret).update(body).digest("hex");
}

export const sealChat = (customerId: string, chat: Unsigned): ChatProof => ({ ...chat, seal: sign(customerId, chat) });

/** True only for a chat this server signed for this shopper and nobody has changed. */
export function chatIsGenuine(customerId: string, chat: ChatProof): boolean {
  const expected = Buffer.from(sign(customerId, chat));
  const given = Buffer.from(chat.seal);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export const chatExpired = (chat: ChatProof, now: Date) => now.getTime() - chat.issuedAt > CHAT_MINUTES * 60_000;
