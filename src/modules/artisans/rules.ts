// Maker directory and onboarding rules with no database, shared by the screens and the server.
import { z } from "zod";
import { slugify } from "@/modules/catalog/import/slug";
import { STATES } from "@/modules/checkout/contracts";

export const MAKER_PAGE_SIZE = 6;
export const MAX_SPECIALITIES = 10;

export const makerQuerySchema = z.object({
  q: z.string().trim().max(100).catch(""),
  state: z.string().trim().max(60).catch(""),
  sort: z.enum(["asc", "desc"]).catch("asc"),
  page: z.coerce.number().int().min(1).catch(1),
});
export type MakerQuery = z.infer<typeof makerQuerySchema>;

/** The address's search part, leaving out anything at its default. `maker` is the open record. */
export function makerSearch(query: MakerQuery, maker = ""): string {
  const params = new URLSearchParams(
    Object.entries({ ...query, maker }).flatMap(([k, v]) => (v && !(k === "page" && v === 1) && !(k === "sort" && v === "asc") ? [[k, String(v)]] : [])),
  );
  return params.size ? `?${params}` : "";
}

const line = (max: number) =>
  z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(1).max(max));

/** "Ikat, Korvai" as a list: trimmed, with blanks and repeats dropped. */
export function parseSpecialities(text: string): string[] {
  const seen = new Map<string, string>();
  for (const part of text.split(/[,|]/)) {
    const value = part.trim().replace(/\s+/g, " ");
    if (value && !seen.has(value.toLowerCase())) seen.set(value.toLowerCase(), value);
  }
  return [...seen.values()];
}

export const newMakerSchema = z.object({
  /** Chosen by the form when it opens, so a repeated submission makes one profile. */
  id: z.uuid(),
  name: line(64).refine((v) => slugify(v) !== ""),
  location: line(60),
  state: z.enum(STATES),
  specialities: z.string().max(600).transform(parseSpecialities).pipe(z.array(z.string().max(60)).min(1).max(MAX_SPECIALITIES)),
  story: z.string().trim().min(1).max(2000),
});

export type NewMakerInput = { id: string; name: string; location: string; state: string; specialities: string; story: string };
export type MakerField = Exclude<keyof NewMakerInput, "id">;

export type LoginState = "linked" | "none" | "disabled";
export const LOGIN_LABELS: Record<LoginState, string> = { linked: "Linked", none: "No login", disabled: "Disabled" };

export function loginState(login: { status: "ACTIVE" | "DEACTIVATED" } | null): LoginState {
  if (!login) return "none";
  return login.status === "ACTIVE" ? "linked" : "disabled";
}
