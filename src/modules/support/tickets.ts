import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { orderLabel } from "@/modules/checkout/service";
import type { AttachmentMeta } from "./attachment";
import { MAX_TICKET_FILES, priorityFor, redact, ticketCode, TOPICS } from "./rules";
import { chatIsGenuine, chatProof } from "./transcript";

export const ticketInput = z.object({
  /** One per submission. Sending the same form again returns the same ticket. */
  requestKey: z.string().min(8).max(100),
  topic: z.enum(TOPICS),
  text: z.string().trim().min(1).max(1000),
  orderId: z.uuid().optional(),
  lineId: z.uuid().optional(),
  /** The temporary chat that led here, as the server signed it. It is saved with the ticket. */
  chat: chatProof.optional(),
  human: z.boolean().default(false),
});

export type TicketOutcome =
  | { kind: "created" | "existing"; ticketId: string; code: string; priority: "HIGH" | "NORMAL" }
  | { kind: "invalid"; errors: { text?: "required" } }
  | { kind: "not_found" };

/**
 * Opens a ticket for a signed-in shopper. The related order, line and chat are
 * checked to be theirs. One request key makes one ticket however often it is
 * sent. A ticket always goes to Human Support first: it is queued, and payment,
 * safety and legal issues are marked high priority. The chat transcript stays
 * linked, so the executive sees it.
 */
export async function createTicket(customerId: string, raw: unknown, attachment: AttachmentMeta | null): Promise<TicketOutcome> {
  const parsed = ticketInput.safeParse(raw);
  if (!parsed.success) return parsed.error.issues.some((i) => i.path[0] === "text") ? { kind: "invalid", errors: { text: "required" } } : { kind: "not_found" };
  const { requestKey, topic, text, orderId, lineId, chat, human } = parsed.data;
  const db = getDb();

  const again = await db.ticket.findUnique({ where: { customerId_requestKey: { customerId, requestKey } }, select: { id: true, ticketNumber: true, priority: true } });
  if (again) return { kind: "existing", ticketId: again.id, code: ticketCode(again.ticketNumber), priority: again.priority };

  let related = "";
  if (orderId) {
    const order = await db.order.findFirst({ where: { id: orderId, customerId }, select: { orderNumber: true, items: lineId ? { where: { id: lineId }, select: { productName: true } } : false } });
    if (!order || (lineId && !order.items?.length)) return { kind: "not_found" };
    related = `${orderLabel(order.orderNumber)}${order.items?.[0] ? ` · ${order.items[0].productName}` : ""}`;
  } else if (lineId) return { kind: "not_found" };
  if (chat && !chatIsGenuine(customerId, chat)) return { kind: "not_found" };

  const priority = priorityFor(topic, text);
  try {
    const ticket = await db.$transaction(async (tx) => {
      // Only now is the chat stored, with contact and card numbers removed.
      const conversation = chat?.history.length
        ? await tx.chatConversation.create({
            data: {
              customerId,
              feature: "SUPPORT",
              messages: { create: chat.history.map((m, i) => ({ sequence: i + 1, role: m.role, content: redact(m.content), createdAt: new Date(m.at) })) },
            },
            select: { id: true },
          })
        : null;
      const t = await tx.ticket.create({
        data: {
          customerId,
          orderId: orderId ?? null,
          conversationId: conversation?.id ?? null,
          requestKey,
          category: topic,
          priority,
          subject: text.slice(0, 80),
          humanAssisted: human,
          messages: {
            create: [
              { sequence: 1, authorKind: "CUSTOMER", authorId: customerId, body: text },
              ...(related ? [{ sequence: 2, authorKind: "SYSTEM" as const, kind: "STATUS_CHANGE" as const, body: `Related purchase: ${related}` }] : []),
              { sequence: related ? 3 : 2, authorKind: "SYSTEM" as const, kind: "STATUS_CHANGE" as const, body: "Ticket received. Waiting for a support executive." },
            ],
          },
          ...(attachment ? { attachments: { create: attachment } } : {}),
        },
        select: { id: true, ticketNumber: true, customer: { select: { email: true } } },
      });
      await tx.mailMessage.create({
        data: {
          eventKey: `ticket-created:${t.id}`,
          recipient: t.customer.email,
          template: "ticket-created",
          subject: `We received your request ${ticketCode(t.ticketNumber)}`,
          body: `Your ticket ${ticketCode(t.ticketNumber)} is queued for a support executive. Keep this number to follow up.`,
        },
      });
      return t;
    });
    return { kind: "created", ticketId: ticket.id, code: ticketCode(ticket.ticketNumber), priority };
  } catch (error) {
    // Two sends at once: the second hits the unique key and gets the first ticket.
    const winner = await db.ticket.findUnique({ where: { customerId_requestKey: { customerId, requestKey } }, select: { id: true, ticketNumber: true, priority: true } });
    if (winner) return { kind: "existing", ticketId: winner.id, code: ticketCode(winner.ticketNumber), priority: winner.priority };
    throw error;
  }
}

// ───────────────────────────── Reading ─────────────────────────────

export type TicketView = {
  id: string;
  code: string;
  status: "QUEUED" | "IN_PROGRESS" | "WAITING_CUSTOMER" | "RESOLVED" | "CLOSED";
  priority: "HIGH" | "NORMAL";
  subject: string;
  context: string;
  createdLabel: string;
  /** The day it was raised, in India, as YYYY-MM-DD (for sorting and filters) and as "5 Jan 2027". */
  createdOn: string;
  createdDate: string;
  closed: boolean;
  rating: number | null;
  attachments: string[];
  /** Public messages only. Internal notes are never read here. */
  messages: { id: string; from: "CUSTOMER" | "STAFF" | "AI_AGENT" | "SYSTEM"; body: string; atLabel: string }[];
};

const label = (d: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d);

const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const dayLabel = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

/** Only this shopper's tickets, newest first, without internal notes. The support page shows the latest few; the history page asks for more. */
export async function listTickets(customerId: string, limit = 30): Promise<TicketView[]> {
  const rows = await getDb().ticket.findMany({
    where: { customerId },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      order: { select: { orderNumber: true } },
      ratings: { select: { score: true, interaction: true } },
      attachments: { select: { fileName: true } },
      messages: { where: { kind: { not: "INTERNAL_NOTE" } }, orderBy: { sequence: "asc" } },
    },
  });
  return rows.map((t) => ({
    id: t.id,
    code: ticketCode(t.ticketNumber),
    status: t.status,
    priority: t.priority,
    subject: t.subject,
    context: t.order ? orderLabel(t.order.orderNumber) : "",
    createdLabel: label(t.createdAt),
    createdOn: day.format(t.createdAt),
    createdDate: dayLabel.format(t.createdAt),
    closed: t.status === "RESOLVED" || t.status === "CLOSED",
    rating: t.ratings.find((r) => r.interaction === t.interaction)?.score ?? null,
    attachments: t.attachments.map((a) => a.fileName),
    messages: t.messages.map((m) => ({ id: m.id, from: m.authorKind, body: m.body, atLabel: label(m.createdAt) })),
  }));
}

// ───────────────────────────── Changes ─────────────────────────────

export type TicketChange = { kind: "ok"; duplicate?: true } | { kind: "not_found" } | { kind: "invalid" } | { kind: "unavailable" } | { kind: "full" };

/** Locks the ticket row, then adds the next numbered entry. `check` decides whether the change is allowed in the ticket's current state. */
async function change(
  customerId: string,
  ticketId: string,
  check: (t: { status: string }) => boolean,
  apply: (tx: Parameters<Parameters<ReturnType<typeof getDb>["$transaction"]>[0]>[0], next: number) => Promise<TicketChange | void>,
): Promise<TicketChange> {
  if (!z.uuid().safeParse(ticketId).success) return { kind: "not_found" };
  return getDb().$transaction(async (tx): Promise<TicketChange> => {
    await tx.$queryRaw`SELECT id FROM ticket WHERE id = ${ticketId}::uuid FOR UPDATE`;
    const ticket = await tx.ticket.findFirst({ where: { id: ticketId, customerId }, select: { status: true } });
    if (!ticket) return { kind: "not_found" };
    if (!check(ticket)) return { kind: "unavailable" };
    const last = await tx.ticketMessage.aggregate({ where: { ticketId }, _max: { sequence: true } });
    return (await apply(tx, (last._max.sequence ?? 0) + 1)) ?? { kind: "ok" };
  });
}

const open = (t: { status: string }) => t.status !== "RESOLVED" && t.status !== "CLOSED";

/**
 * A reply from the shopper on their own open ticket, with an optional file. It
 * returns a ticket that was waiting for them to the staff. Sending the same words
 * and file again straight away adds nothing, so a retry is safe.
 */
export function replyToTicket(customerId: string, ticketId: string, raw: unknown, attachment: AttachmentMeta | null = null): Promise<TicketChange> {
  const body = z.string().trim().min(1).max(600).safeParse(raw);
  if (!body.success) return Promise.resolve({ kind: "invalid" });
  return change(customerId, ticketId, open, async (tx, sequence) => {
    const last = await tx.ticketMessage.findFirst({ where: { ticketId }, orderBy: { sequence: "desc" }, select: { authorId: true, body: true } });
    const files = await tx.ticketAttachment.findMany({ where: { ticketId }, orderBy: { createdAt: "desc" }, select: { fileName: true, sizeBytes: true } });
    if (last?.authorId === customerId && last.body === body.data && (!attachment || (files[0]?.fileName === attachment.fileName && files[0].sizeBytes === attachment.sizeBytes))) {
      return { kind: "ok", duplicate: true };
    }
    if (attachment && files.length >= MAX_TICKET_FILES) return { kind: "full" };
    await tx.ticketMessage.create({ data: { ticketId, sequence, authorKind: "CUSTOMER", authorId: customerId, body: body.data } });
    if (attachment) await tx.ticketAttachment.create({ data: { ticketId, ...attachment } });
    await tx.ticket.updateMany({ where: { id: ticketId, status: "WAITING_CUSTOMER" }, data: { status: "IN_PROGRESS" } });
  });
}

/** Reopens a resolved or closed ticket. It keeps its number, its messages and its attachments, and returns to the human queue. */
export function reopenTicket(customerId: string, ticketId: string): Promise<TicketChange> {
  return change(customerId, ticketId, (t) => !open(t), async (tx, sequence) => {
    await tx.ticket.update({ where: { id: ticketId }, data: { status: "QUEUED", resolvedAt: null, resolutionSummary: null, ownerId: null, interaction: { increment: 1 } } });
    await tx.ticketMessage.create({ data: { ticketId, sequence, authorKind: "SYSTEM", kind: "STATUS_CHANGE", body: "Reopened · returned to the human queue." } });
  });
}

/** A rating for a finished round of a ticket, once, only by its owner. */
export function rateTicket(customerId: string, ticketId: string, raw: unknown): Promise<TicketChange> {
  const score = z.number().int().min(1).max(5).safeParse(raw);
  if (!score.success) return Promise.resolve({ kind: "invalid" });
  return change(customerId, ticketId, (t) => !open(t), async (tx) => {
    const { interaction } = await tx.ticket.findUniqueOrThrow({ where: { id: ticketId }, select: { interaction: true } });
    await tx.supportRating.upsert({ where: { ticketId_interaction: { ticketId, interaction } }, update: {}, create: { ticketId, interaction, customerId, score: score.data } });
  });
}
