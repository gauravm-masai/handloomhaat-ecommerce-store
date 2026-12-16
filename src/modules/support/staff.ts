import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { orderLabel } from "@/modules/checkout/service";
import { assertPermission, audit } from "@/modules/access/guard";
import { handoffReason, orderNumberFrom, ticketCode, ticketNumberFrom } from "./rules";
import { getSupportFile } from "./storage";

// The Human Customer Support queue (PRD-06 J06). Every read and change checks the
// actor's permission here. Shoppers never reach this file: their own queries are in
// tickets.ts and are scoped to them.

const HANDLE = "support.escalation.handle";
const PAGE_SIZE = 20;
const OPEN = ["QUEUED", "IN_PROGRESS", "WAITING_CUSTOMER"] as const;

export const QUEUE_STATUSES = ["open", ...OPEN, "RESOLVED", "CLOSED", "all"] as const;
export const QUEUE_OWNERS = ["all", "unassigned", "mine"] as const;

const queueInput = z.object({
  search: z.string().trim().max(80).catch(""),
  priority: z.enum(["", "HIGH", "NORMAL"]).catch(""),
  status: z.enum(QUEUE_STATUSES).catch("open"),
  owner: z.enum(QUEUE_OWNERS).catch("all"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type QueueFilter = z.infer<typeof queueInput>;

const label = (d: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d);

/** What the actor may see beyond the permission their page needs. The caller checks that one first. */
export async function grants(actorId: string): Promise<Set<string>> {
  const user = await getDb().staffUser.findUnique({
    where: { id: actorId },
    select: { roles: { where: { role: { retiredAt: null } }, select: { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } } } },
  });
  return new Set(user?.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.code)));
}

/** The queue: high priority first, then the longest waiting. The order is stable across pages. */
export async function listQueue(actorId: string, raw: unknown) {
  await assertPermission(actorId, HANDLE);
  const may = await grants(actorId);
  const filter = queueInput.parse(raw);
  const db = getDb();
  const open: Prisma.TicketWhereInput = { status: { in: [...OPEN] } };
  const and: Prisma.TicketWhereInput[] = [];
  if (filter.status === "open") and.push(open);
  else if (filter.status !== "all") and.push({ status: filter.status });
  if (filter.priority) and.push({ priority: filter.priority });
  if (filter.owner === "unassigned") and.push({ ownerId: null });
  if (filter.owner === "mine") and.push({ ownerId: actorId });
  if (filter.search) {
    const ticket = ticketNumberFrom(filter.search);
    const order = orderNumberFrom(filter.search);
    if (ticket !== null) and.push({ ticketNumber: ticket });
    else if (order !== null) and.push({ order: { orderNumber: order } });
    else {
      const has = { contains: filter.search, mode: "insensitive" as const };
      and.push({ OR: [{ subject: has }, ...(may.has("customer.detail.view") ? [{ customer: { OR: [{ name: has }, { email: has }] } }] : [])] });
    }
  }
  const where: Prisma.TicketWhereInput = { AND: and };

  const [total, rows, unassigned, high, mine] = await Promise.all([
    db.ticket.count({ where }),
    db.ticket.findMany({
      where,
      // NORMAL comes before HIGH in the enum, so descending puts HIGH first.
      orderBy: [{ priority: "desc" }, { createdAt: "asc" }, { id: "asc" }],
      skip: (filter.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, ticketNumber: true, subject: true, category: true, priority: true, status: true, createdAt: true,
        owner: { select: { name: true } },
        customer: { select: { name: true } },
        order: { select: { orderNumber: true } },
      },
    }),
    db.ticket.count({ where: { ...open, ownerId: null } }),
    db.ticket.count({ where: { ...open, priority: "HIGH" } }),
    db.ticket.count({ where: { ...open, ownerId: actorId } }),
  ]);

  return {
    filter,
    counts: { unassigned, high, mine },
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map((t) => ({
      id: t.id,
      code: ticketCode(t.ticketNumber),
      subject: t.subject,
      category: t.category,
      priority: t.priority,
      status: t.status,
      customer: may.has("customer.detail.view") ? t.customer.name : "Customer",
      order: t.order ? orderLabel(t.order.orderNumber) : "",
      owner: t.owner?.name ?? "",
      createdLabel: label(t.createdAt),
    })),
  };
}

/** One case with everything an executive needs: why it came, the chat, the timeline, the files and the order. Null if there is no such ticket. */
export async function getStaffTicket(actorId: string, ticketId: string) {
  await assertPermission(actorId, HANDLE);
  const may = await grants(actorId);
  if (!z.uuid().safeParse(ticketId).success) return null;
  const t = await getDb().ticket.findUnique({
    where: { id: ticketId },
    include: {
      owner: { select: { id: true, name: true } },
      customer: { select: { name: true, email: true } },
      ratings: { orderBy: { interaction: "asc" }, select: { score: true, interaction: true } },
      attachments: { orderBy: { createdAt: "asc" }, select: { id: true, fileName: true, sizeBytes: true } },
      messages: { orderBy: { sequence: "asc" } },
      conversation: { select: { messages: { orderBy: { sequence: "asc" }, select: { id: true, role: true, content: true, createdAt: true } } } },
      order: {
        select: {
          id: true, orderNumber: true, status: true, totalPaise: true,
          items: { orderBy: { lineNumber: "asc" }, select: { id: true, productName: true, quantity: true, cancelledQuantity: true, customised: true, returnRequests: { select: { remedy: true, reason: true, status: true } } } },
          refundRequests: { orderBy: { createdAt: "asc" }, select: { id: true, status: true, amountPaise: true, reason: true } },
        },
      },
    },
  });
  if (!t) return null;

  // Names of the staff who wrote entries. The actor is recorded on every entry.
  const authors = [...new Set(t.messages.filter((m) => m.authorKind === "STAFF" && m.authorId).map((m) => m.authorId!))];
  const names = new Map((await getDb().staffUser.findMany({ where: { id: { in: authors } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));

  return {
    id: t.id,
    code: ticketCode(t.ticketNumber),
    subject: t.subject,
    category: t.category,
    priority: t.priority,
    status: t.status,
    open: (OPEN as readonly string[]).includes(t.status),
    reason: handoffReason(t.category, t.priority, t.humanAssisted),
    owner: t.owner ? { name: t.owner.name, mine: t.owner.id === actorId } : null,
    customer: may.has("customer.detail.view") ? t.customer : null,
    createdLabel: label(t.createdAt),
    ratings: t.ratings,
    attachments: t.attachments,
    transcript: (t.conversation?.messages ?? []).map((m) => ({ id: m.id, from: m.role, body: m.content, atLabel: label(m.createdAt) })),
    entries: t.messages.map((m) => ({
      id: m.id,
      kind: m.kind,
      from: m.authorKind === "STAFF" ? (names.get(m.authorId ?? "") ?? "Support staff") : m.authorKind === "CUSTOMER" ? "Customer" : m.authorKind === "AI_AGENT" ? "AI support" : "System",
      body: m.body,
      atLabel: label(m.createdAt),
    })),
    order:
      t.order && may.has("order.all.view")
        ? {
            id: t.order.id,
            number: orderLabel(t.order.orderNumber),
            status: t.order.status,
            totalPaise: Number(t.order.totalPaise),
            items: t.order.items,
            refunds: t.order.refundRequests.map((r) => ({ id: r.id, status: r.status, amountPaise: Number(r.amountPaise), reason: r.reason })),
          }
        : null,
    orderNumber: t.order ? orderLabel(t.order.orderNumber) : "",
  };
}
export type StaffTicket = NonNullable<Awaited<ReturnType<typeof getStaffTicket>>>;

/** The bytes of one private attachment, for an executive only. */
export async function readStaffAttachment(actorId: string, attachmentId: string) {
  await assertPermission(actorId, HANDLE);
  if (!z.uuid().safeParse(attachmentId).success) return null;
  const file = await getDb().ticketAttachment.findUnique({ where: { id: attachmentId }, select: { objectKey: true, fileName: true, mimeType: true } });
  if (!file) return null;
  return { fileName: file.fileName, mimeType: file.mimeType, bytes: await getSupportFile(file.objectKey) };
}

// ───────────────────────────── Changes ─────────────────────────────

export type StaffChange =
  | { ok: true }
  | { ok: false; problem: "taken"; owner: string }
  | { ok: false; problem: "denied" | "missing" | "closed" | "not_owner" | "empty" };

/**
 * Gives an unassigned open ticket to the actor. The update only matches while there
 * is no owner, so of two executives claiming at once exactly one wins and the other
 * is told who has it.
 */
export async function claimTicket(actorId: string, ticketId: string): Promise<StaffChange> {
  await assertPermission(actorId, HANDLE);
  if (!z.uuid().safeParse(ticketId).success) return { ok: false, problem: "missing" };
  return getDb().$transaction(async (tx): Promise<StaffChange> => {
    await tx.$queryRaw`SELECT id FROM ticket WHERE id = ${ticketId}::uuid FOR UPDATE`;
    const ticket = await tx.ticket.findUnique({ where: { id: ticketId }, select: { status: true, ownerId: true, owner: { select: { name: true } } } });
    if (!ticket) return { ok: false, problem: "missing" };
    if (!(OPEN as readonly string[]).includes(ticket.status)) return { ok: false, problem: "closed" };
    if (ticket.ownerId) return ticket.ownerId === actorId ? { ok: true } : { ok: false, problem: "taken", owner: ticket.owner?.name ?? "another executive" };
    await tx.ticket.update({ where: { id: ticketId }, data: { ownerId: actorId, status: ticket.status === "QUEUED" ? "IN_PROGRESS" : ticket.status } });
    const last = await tx.ticketMessage.aggregate({ where: { ticketId }, _max: { sequence: true } });
    await tx.ticketMessage.create({ data: { ticketId, sequence: (last._max.sequence ?? 0) + 1, kind: "STATUS_CHANGE", authorKind: "STAFF", authorId: actorId, body: "A support executive has taken your ticket." } });
    await audit(tx, actorId, { action: "support.ticket.claim", target: `ticket:${ticketId}` });
    return { ok: true };
  });
}

export const WRITE_MODES = ["reply", "request", "note"] as const;
export type WriteMode = (typeof WRITE_MODES)[number];
const writeInput = z.object({ mode: z.enum(WRITE_MODES), text: z.string().trim().min(1).max(1000) });

/**
 * The owner writes on their open ticket: a reply the customer sees, a request for
 * information (the ticket then waits for the customer, who gets one message), or a
 * private note. Sending the same words again straight away adds nothing.
 */
export async function writeOnTicket(actorId: string, ticketId: string, raw: unknown): Promise<StaffChange> {
  await assertPermission(actorId, HANDLE);
  const parsed = writeInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "empty" };
  if (!z.uuid().safeParse(ticketId).success) return { ok: false, problem: "missing" };
  const { mode, text } = parsed.data;
  const kind = mode === "note" ? ("INTERNAL_NOTE" as const) : ("MESSAGE" as const);

  return getDb().$transaction(async (tx): Promise<StaffChange> => {
    await tx.$queryRaw`SELECT id FROM ticket WHERE id = ${ticketId}::uuid FOR UPDATE`;
    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: { ticketNumber: true, status: true, ownerId: true, customer: { select: { email: true } }, messages: { orderBy: { sequence: "desc" }, take: 1 } },
    });
    if (!ticket) return { ok: false, problem: "missing" };
    if (!(OPEN as readonly string[]).includes(ticket.status)) return { ok: false, problem: "closed" };
    if (ticket.ownerId !== actorId) return { ok: false, problem: "not_owner" };
    const last = ticket.messages[0];
    if (last && last.authorId === actorId && last.kind === kind && last.body === text && (mode !== "request" || ticket.status === "WAITING_CUSTOMER")) return { ok: true };

    const sequence = (last?.sequence ?? 0) + 1;
    await tx.ticketMessage.create({ data: { ticketId, sequence, kind, authorKind: "STAFF", authorId: actorId, body: text } });
    if (mode === "request") {
      await tx.ticket.update({ where: { id: ticketId }, data: { status: "WAITING_CUSTOMER" } });
      const code = ticketCode(ticket.ticketNumber);
      await tx.mailMessage.create({
        data: {
          eventKey: `ticket-info:${ticketId}:${sequence}`,
          recipient: ticket.customer.email,
          template: "ticket-information",
          subject: `We need more information for ${code}`,
          // The question itself stays in the ticket, not in the mail.
          body: `Our support team has asked you a question on ticket ${code}. Sign in and open Customer support to reply.`,
        },
      });
    }
    // The note's words are not copied into the audit log.
    await audit(tx, actorId, { action: `support.ticket.${mode}`, target: `ticket:${ticketId}` });
    return { ok: true };
  });
}
