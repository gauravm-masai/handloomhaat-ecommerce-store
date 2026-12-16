// Product attribution filters with no database, shared by the screen and the server.
import { z } from "zod";

export const LINK_PAGE_SIZE = 6;

export const linkQuerySchema = z.object({
  q: z.string().trim().max(100).catch(""),
  link: z.enum(["", "linked", "unlinked"]).catch(""),
  status: z.enum(["", "DRAFT", "PUBLISHED", "UNPUBLISHED"]).catch(""),
  page: z.coerce.number().int().min(1).catch(1),
});
export type LinkQuery = z.infer<typeof linkQuerySchema>;

export function linkSearch(query: LinkQuery): string {
  const params = new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (v && !(k === "page" && v === 1) ? [[k, String(v)]] : [])));
  return params.size ? `?${params}` : "";
}
