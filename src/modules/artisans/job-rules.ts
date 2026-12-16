// The custom production queue's rules that need no database.
import { z } from "zod";

export const JOB_PAGE_SIZE = 8;
export const RESPONSE_MAX = 500;
export const JOB_VIEWS = { open: "Assigned", overdue: "Overdue", ready: "Ready" } as const;

const text = z.preprocess((v) => (typeof v === "string" ? v.trim().slice(0, 100) : ""), z.string());

export const jobQuerySchema = z.object({
  q: text,
  view: z.enum(["", "open", "overdue", "ready"]).catch(""),
  maker: z.uuid().or(z.literal("")).catch(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type JobQuery = z.infer<typeof jobQuerySchema>;

export function jobSearch(query: JobQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.view) params.set("view", query.view);
  if (query.maker) params.set("maker", query.maker);
  if (query.page > 1) params.set("page", String(query.page));
  const all = params.toString();
  return all ? `?${all}` : "";
}

/** One job per order line, so the order and line number name it. */
export const jobRef = (orderNumber: number, lineNumber: number) => `JOB-${orderNumber}-${lineNumber}`;

/** The order number inside "HH-000123", "JOB-123-1" or "123", or null. */
export function orderNumberIn(search: string): number | null {
  const match = /^(?:hh-?|job-?)?0*(\d{1,9})(?:-\d{1,3})?$/i.exec(search.trim());
  return match ? Number(match[1]) : null;
}

/** Due on the promised date itself; overdue from the next day in India, while still not ready. Dates are YYYY-MM-DD. */
export const isOverdue = (state: "ASSIGNED" | "READY", due: string, today: string) => state === "ASSIGNED" && due < today;

export const responseSchema = z.string().trim().min(1).max(RESPONSE_MAX);
