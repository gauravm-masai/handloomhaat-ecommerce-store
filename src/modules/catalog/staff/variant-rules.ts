// SKU and base price rules with no database, shared by the screen and the server.
import { z } from "zod";
import { rupeesToPaise } from "../import/numbers";

export const normaliseSku = (sku: string) => sku.trim().toUpperCase();
const SKU = /^[A-Z0-9][A-Z0-9_-]{0,59}$/;

const word = z.string().trim().max(40);

export const variantSchema = z
  .object({
    /** Names the row while it has no id, so a photo can point at it. */
    key: z.string().min(1).max(40),
    id: z.uuid().nullable(),
    sku: z.string().trim().max(60),
    colour: word,
    size: word,
    /** Rupees as typed, for example "4250" or "4250.50". */
    price: z.string().trim().max(14),
    active: z.boolean(),
  })
  // A stored SKU is kept exactly as it is: the import may use lower case or a dot.
  .transform((v) => (v.id ? v : { ...v, sku: normaliseSku(v.sku) }));
export type VariantInput = z.output<typeof variantSchema>;

export { rupeesToPaise };

/** Whole paise as the rupees a person would type. */
export function paiseToRupees(paise: bigint): string {
  const part = paise % 100n;
  return part === 0n ? String(paise / 100n) : `${paise / 100n}.${String(part).padStart(2, "0")}`;
}

export type VariantProblem = { problem: "sku" | "price" | "duplicate" | "combo" | "optionless"; skus: string[] };

const combination = (v: { colour: string; size: string }) => `${v.colour.toLowerCase()}|${v.size.toLowerCase()}`;

/** The first rule a product's SKUs break, naming every SKU that breaks it, or null. */
export function variantProblem(list: (Pick<VariantInput, "sku" | "colour" | "size" | "price" | "active"> & { id?: string | null })[]): VariantProblem | null {
  const broken = (problem: VariantProblem["problem"], rows: typeof list): VariantProblem | null =>
    rows.length ? { problem, skus: [...new Set(rows.map((v) => v.sku || "(no SKU)"))] } : null;
  const repeated = (of: (v: (typeof list)[number]) => string) => list.filter((v) => list.filter((o) => of(o) === of(v)).length > 1);
  const active = list.filter((v) => v.active);

  return (
    // The shape rule is for codes being chosen now; stored ones are already in use.
    broken("sku", list.filter((v) => !v.id && !SKU.test(v.sku))) ??
    broken("price", list.filter((v) => rupeesToPaise(v.price) === null)) ??
    broken("duplicate", repeated((v) => v.sku)) ??
    broken("combo", repeated(combination)) ??
    // Choosing between SKUs needs something to choose by.
    broken("optionless", active.length > 1 ? active.filter((v) => !v.colour && !v.size) : [])
  );
}
