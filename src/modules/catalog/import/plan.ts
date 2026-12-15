// Turns the two CSV files into a plan: weavers and whole products that passed
// every check, plus a list of every row that failed and why. Pure: no files,
// no database. A product is loaded only if all of its rows pass.

import { z } from "zod";
import type { CsvResult, CsvRow } from "./csv";
import { rupeesToPaise, toQuarterInches } from "./numbers";
import { slugify } from "./slug";

export type Rejection = {
  file: "products.csv" | "weavers.csv";
  /** Spreadsheet row, or null when the whole product or file is affected. */
  row: number | null;
  /** Product code, SKU or weaver code. */
  key: string;
  reason: string;
};

export type StitchingOptions = {
  designs: string[];
  necklines: string[];
  sleeves: string[];
  linings: string[];
};

/** Quarter-inches by name (bust, waist, shoulder, length), for example 144 for a 36 inch bust. */
export type SizeMeasurements = Record<string, number>;

export type WeaverPlan = {
  row: number;
  code: string;
  slug: string;
  name: string;
  location: string;
  state: string;
  specialities: string[];
  story: string;
  portfolio: { file: string; altText: string; caption: string | null }[];
};

export type VariantPlan = {
  row: number;
  sku: string;
  colour: string;
  size: string;
  pricePaise: bigint;
  measurements: SizeMeasurements | null;
};

export type ImagePlan = {
  file: string;
  altText: string;
  /** Lowest is the cover. */
  position: number;
  /** Null when the picture belongs to the whole product. */
  variantSku: string | null;
  isTryOn: boolean;
};

export type ProductPlan = {
  rows: number[];
  code: string;
  name: string;
  categoryPath: string[];
  collections: string[];
  weaverCode: string;
  productType: string | null;
  craft: string | null;
  weave: string;
  state: string;
  region: string | null;
  fabric: string;
  occasion: string | null;
  description: string | null;
  dimensions: string | null;
  materials: string | null;
  specifications: string | null;
  care: string | null;
  technique: string | null;
  process: string | null;
  neckline: string | null;
  sleeveStyle: string | null;
  backStyle: string | null;
  lining: string | null;
  closure: string | null;
  memberOnly: boolean;
  stitchingAllowed: boolean;
  stitchingOptions: StitchingOptions | null;
  customColourAllowed: boolean;
  tryOnAllowed: boolean;
  variants: VariantPlan[];
  images: ImagePlan[];
};

export type Plan = {
  weavers: WeaverPlan[];
  products: ProductPlan[];
  rejections: Rejection[];
  rejectedWeavers: string[];
  rejectedProducts: string[];
};

// ───────────────────────────── Row rules ─────────────────────────────

const CODE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const CODE_MESSAGE = "may only use letters, digits, dot, dash and underscore";
const IMAGE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(jpe?g|png|webp)$/i;
const IMAGE_FILE_MESSAGE =
  "file names may only use letters, digits, dot, dash and underscore, and must end in .jpg, .jpeg, .png or .webp";
export const MAX_CATEGORY_DEPTH = 3;

const required = z.string().min(1, "is required");
const code = z.string().min(1, "is required").regex(CODE, CODE_MESSAGE);
const optional = z.string().transform((value) => (value === "" ? null : value));
const yesNo = z.enum(["yes", "no"], { error: "must be yes or no" }).transform((v) => v === "yes");
const price = z
  .string()
  .refine(
    (value) => rupeesToPaise(value) !== null,
    "must be an amount above 0 in rupees, like 4250 or 4250.50, with no commas or ₹",
  );

const productRowSchema = z.object({
  product_code: code,
  sku: code,
  name: required,
  category: required,
  collections: optional,
  member_only: yesNo,
  product_type: optional,
  craft: optional,
  weave: required,
  state: required,
  region: optional,
  fabric: required,
  occasion: optional,
  colour: z.string(),
  size: z.string(),
  price_inr: price,
  description: optional,
  dimensions: optional,
  materials: optional,
  specifications: optional,
  care: optional,
  technique: optional,
  production_process: optional,
  weaver_code: code,
  image_files: required,
  image_alt_texts: z.string(),
  image_credit: optional,
  try_on_image_file: optional,
  stitching_allowed: yesNo,
  custom_colour_allowed: yesNo,
  try_on_allowed: yesNo,
  stitch_designs: z.string(),
  stitch_necklines: z.string(),
  stitch_sleeves: z.string(),
  stitch_linings: z.string(),
  neckline: optional,
  sleeve_style: optional,
  back_style: optional,
  lining: optional,
  closure: optional,
  size_bust_in: z.string(),
  size_waist_in: z.string(),
  size_shoulder_in: z.string(),
  size_length_in: z.string(),
});

const weaverRowSchema = z.object({
  weaver_code: code,
  name: required,
  location: required,
  state: required,
  specialities: required,
  story: required,
  portfolio_image_files: z.string(),
  portfolio_alt_texts: z.string(),
  portfolio_captions: z.string(),
  image_credit: optional,
});

/** Columns that must be identical on every row of one product. */
const SAME_ON_EVERY_ROW = [
  "name",
  "category",
  "collections",
  "member_only",
  "product_type",
  "craft",
  "weave",
  "state",
  "region",
  "fabric",
  "occasion",
  "description",
  "dimensions",
  "materials",
  "specifications",
  "care",
  "technique",
  "production_process",
  "weaver_code",
  "try_on_image_file",
  "stitching_allowed",
  "custom_colour_allowed",
  "try_on_allowed",
  "stitch_designs",
  "stitch_necklines",
  "stitch_sleeves",
  "stitch_linings",
  "neckline",
  "sleeve_style",
  "back_style",
  "lining",
  "closure",
] as const;

const splitList = (text: string): string[] =>
  text
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);

const describe = (error: z.ZodError): string =>
  error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");

// ───────────────────────────── Weavers ───────────────────────────────

function planWeavers(
  csv: CsvResult,
  reject: (file: Rejection["file"], row: number | null, key: string, reason: string) => void,
): { weavers: WeaverPlan[]; rejected: Set<string> } {
  const weavers: WeaverPlan[] = [];
  const rejected = new Set<string>();
  const firstRow = new Map<string, number>();
  const slugs = new Map<string, string>();

  for (const bad of csv.badRows) {
    reject("weavers.csv", bad.row, bad.key, bad.reason);
    rejected.add(bad.key);
  }

  for (const { row, cells } of csv.rows) {
    const key = cells.weaver_code ?? "";
    const parsed = weaverRowSchema.safeParse(cells);
    if (!parsed.success) {
      reject("weavers.csv", row, key, describe(parsed.error));
      rejected.add(key);
      continue;
    }
    const d = parsed.data;
    const earlier = firstRow.get(d.weaver_code);
    if (earlier !== undefined) {
      reject("weavers.csv", row, key, `weaver_code is repeated, first used on row ${earlier}`);
      continue;
    }
    firstRow.set(d.weaver_code, row);

    const errors: string[] = [];
    const files = splitList(d.portfolio_image_files);
    const alts = splitList(d.portfolio_alt_texts);
    const captions = splitList(d.portfolio_captions);
    if (files.length !== new Set(files).size) errors.push("portfolio_image_files: a file is listed twice");
    for (const file of files) {
      if (!IMAGE_FILE.test(file)) errors.push(`portfolio_image_files: ${file}: ${IMAGE_FILE_MESSAGE}`);
    }
    if (files.length > 0 && alts.length !== files.length) {
      errors.push(`portfolio_alt_texts: ${alts.length} texts for ${files.length} images`);
    }
    if (captions.length > 0 && captions.length !== files.length) {
      errors.push(`portfolio_captions: ${captions.length} captions for ${files.length} images`);
    }
    if (errors.length) {
      reject("weavers.csv", row, key, errors.join("; "));
      rejected.add(key);
      continue;
    }

    let slug = slugify(d.name);
    if (slugs.has(slug)) slug = slugify(`${d.name} ${d.weaver_code}`);
    slugs.set(slug, d.weaver_code);

    weavers.push({
      row,
      code: d.weaver_code,
      slug,
      name: d.name,
      location: d.location,
      state: d.state,
      specialities: splitList(d.specialities),
      story: d.story,
      portfolio: files.map((file, i) => ({
        file,
        altText: alts[i] ?? "",
        caption: captions[i] ?? null,
      })),
    });
  }
  return { weavers, rejected };
}

// ───────────────────────────── Products ──────────────────────────────

type ParsedRow = { row: number; cells: Record<string, string>; d: z.output<typeof productRowSchema> };

function measurementsOf(
  d: ParsedRow["d"],
  fail: (message: string) => void,
): SizeMeasurements | null {
  const columns = [
    ["bust", "size_bust_in", d.size_bust_in],
    ["waist", "size_waist_in", d.size_waist_in],
    ["shoulder", "size_shoulder_in", d.size_shoulder_in],
    ["length", "size_length_in", d.size_length_in],
  ] as const;
  const result: SizeMeasurements = {};
  for (const [name, column, text] of columns) {
    if (text === "") continue;
    const quarters = toQuarterInches(text);
    if (quarters === null) fail(`${column}: must be inches above 0 in steps of 0.25, like 36 or 13.5`);
    else result[name] = quarters;
  }
  return Object.keys(result).length ? result : null;
}

function planProduct(
  rows: CsvRow[],
  context: {
    weavers: Set<string>;
    rejectedWeavers: Set<string>;
    skuRows: Map<string, number>;
    unreadable: { row: number; reason: string }[];
  },
): { plan: ProductPlan | null; errors: { row: number | null; reason: string }[] } {
  const errors: { row: number | null; reason: string }[] = [];
  for (const bad of context.unreadable) {
    errors.push({ row: bad.row, reason: bad.reason });
  }

  const valid: ParsedRow[] = [];
  for (const { row, cells } of rows) {
    const parsed = productRowSchema.safeParse(cells);
    if (parsed.success) valid.push({ row, cells, d: parsed.data });
    else errors.push({ row, reason: describe(parsed.error) });
  }
  const first = valid[0];
  if (!first) return { plan: null, errors };

  const rowError = (row: number, reason: string) => errors.push({ row, reason });

  // Same value on every row of the product.
  for (const other of valid.slice(1)) {
    for (const column of SAME_ON_EVERY_ROW) {
      if (other.cells[column] !== first.cells[column]) {
        rowError(other.row, `${column}: differs from row ${first.row}, it must be the same on every row of a product`);
      }
    }
  }

  // Unique SKU in the file, unique colour and size inside the product.
  const combos = new Map<string, number>();
  for (const r of valid) {
    const earlier = context.skuRows.get(r.d.sku);
    if (earlier !== undefined) rowError(r.row, `sku: ${r.d.sku} is repeated, first used on row ${earlier}`);
    else context.skuRows.set(r.d.sku, r.row);

    const combo = `${r.d.colour.toLowerCase()}|${r.d.size.toLowerCase()}`;
    const same = combos.get(combo);
    if (same !== undefined) {
      rowError(r.row, `colour and size repeat row ${same}; each row needs its own colour and size`);
    } else {
      combos.set(combo, r.row);
    }
  }

  // Weaver.
  if (context.rejectedWeavers.has(first.d.weaver_code)) {
    rowError(first.row, `weaver_code: ${first.d.weaver_code} failed its checks, see weavers.csv`);
  } else if (!context.weavers.has(first.d.weaver_code)) {
    rowError(first.row, `weaver_code: ${first.d.weaver_code} is not in weavers.csv`);
  }

  // Category path.
  const categoryPath = first.d.category.split(">").map((part) => part.trim());
  if (categoryPath.some((part) => part === "") || categoryPath.length > MAX_CATEGORY_DEPTH) {
    rowError(
      first.row,
      `category: use "Parent > Child" with no empty parts, at most ${MAX_CATEGORY_DEPTH} levels`,
    );
  }

  // Stitching and try-on.
  const stitching: StitchingOptions = {
    designs: splitList(first.d.stitch_designs),
    necklines: splitList(first.d.stitch_necklines),
    sleeves: splitList(first.d.stitch_sleeves),
    linings: splitList(first.d.stitch_linings),
  };
  if (first.d.stitching_allowed) {
    for (const [column, list] of [
      ["stitch_designs", stitching.designs],
      ["stitch_necklines", stitching.necklines],
      ["stitch_sleeves", stitching.sleeves],
      ["stitch_linings", stitching.linings],
    ] as const) {
      if (list.length === 0) rowError(first.row, `${column}: needed because stitching_allowed is yes`);
    }
  }
  if (first.d.try_on_allowed) {
    if (!first.d.try_on_image_file) rowError(first.row, "try_on_image_file: needed because try_on_allowed is yes");
    if (!first.d.product_type) rowError(first.row, "product_type: needed because try_on_allowed is yes");
  }

  // Variants, images.
  const variants: VariantPlan[] = [];
  const perRow: { r: ParsedRow; files: string[]; alts: string[] }[] = [];
  for (const r of valid) {
    variants.push({
      row: r.row,
      sku: r.d.sku,
      colour: r.d.colour,
      size: r.d.size,
      pricePaise: rupeesToPaise(r.d.price_inr) ?? 0n,
      measurements: measurementsOf(r.d, (message) => rowError(r.row, message)),
    });

    const files = splitList(r.d.image_files);
    const alts = splitList(r.d.image_alt_texts);
    if (files.length === 0) rowError(r.row, "image_files: at least one image is needed");
    if (files.length !== new Set(files).size) rowError(r.row, "image_files: a file is listed twice");
    for (const file of files) {
      if (!IMAGE_FILE.test(file)) rowError(r.row, `image_files: ${file}: ${IMAGE_FILE_MESSAGE}`);
    }
    if (alts.length > 0 && alts.length !== files.length) {
      rowError(r.row, `image_alt_texts: ${alts.length} texts for ${files.length} images`);
    }
    if (r.d.try_on_image_file && !files.includes(r.d.try_on_image_file)) {
      rowError(r.row, "try_on_image_file: must also be listed in image_files");
    }
    perRow.push({ r, files, alts });
  }

  const byFile = new Map<string, { at: number[]; position: number; altText: string }>();
  perRow.forEach(({ r, files, alts }, rowIndex) => {
    files.forEach((file, index) => {
      const known = byFile.get(file);
      if (known) {
        known.at.push(rowIndex);
        return;
      }
      byFile.set(file, {
        at: [rowIndex],
        position: byFile.size,
        altText:
          alts[index] ??
          `${r.d.name}${r.d.colour ? `, ${r.d.colour}` : ""} (image ${index + 1})`,
      });
    });
  });

  const images: ImagePlan[] = [];
  for (const [file, info] of byFile) {
    let variantSku: string | null = null;
    // A picture on every row belongs to the product. On some rows it must be one colour's.
    if (info.at.length !== valid.length) {
      const colours = new Set(info.at.map((i) => valid[i]?.d.colour.toLowerCase()));
      const owner = valid[info.at[0] ?? 0];
      if (colours.size > 1) {
        rowError(
          owner?.row ?? first.row,
          `image_files: ${file} is on rows of different colours; list it on every row or on one colour only`,
        );
      } else {
        variantSku = owner?.d.sku ?? null;
      }
    }
    images.push({
      file,
      altText: info.altText,
      position: info.position,
      variantSku,
      isTryOn: file === first.d.try_on_image_file,
    });
  }

  if (errors.length) return { plan: null, errors };

  const d = first.d;
  return {
    errors,
    plan: {
      rows: valid.map((r) => r.row),
      code: d.product_code,
      name: d.name,
      categoryPath,
      collections: [...new Set(splitList(d.collections ?? ""))],
      weaverCode: d.weaver_code,
      productType: d.product_type,
      craft: d.craft,
      weave: d.weave,
      state: d.state,
      region: d.region,
      fabric: d.fabric,
      occasion: d.occasion,
      description: d.description,
      dimensions: d.dimensions,
      materials: d.materials,
      specifications: d.specifications,
      care: d.care,
      technique: d.technique,
      process: d.production_process,
      neckline: d.neckline,
      sleeveStyle: d.sleeve_style,
      backStyle: d.back_style,
      lining: d.lining,
      closure: d.closure,
      memberOnly: d.member_only,
      stitchingAllowed: d.stitching_allowed,
      stitchingOptions: d.stitching_allowed ? stitching : null,
      customColourAllowed: d.custom_colour_allowed,
      tryOnAllowed: d.try_on_allowed,
      variants,
      images,
    },
  };
}

export function buildPlan(products: CsvResult, weavers: CsvResult): Plan {
  const rejections: Rejection[] = [];
  const reject = (file: Rejection["file"], row: number | null, key: string, reason: string) =>
    rejections.push({ file, row, key, reason });

  const { weavers: weaverPlans, rejected: rejectedWeavers } = planWeavers(weavers, reject);

  // Group the rows by product code, in file order.
  const groups = new Map<string, CsvRow[]>();
  for (const csvRow of products.rows) {
    const key = csvRow.cells.product_code ?? "";
    if (key === "") {
      reject("products.csv", csvRow.row, "", "product_code: is required");
      continue;
    }
    groups.set(key, [...(groups.get(key) ?? []), csvRow]);
  }
  const unreadable = new Map<string, { row: number; reason: string }[]>();
  for (const bad of products.badRows) {
    unreadable.set(bad.key, [...(unreadable.get(bad.key) ?? []), { row: bad.row, reason: bad.reason }]);
    if (!groups.has(bad.key)) groups.set(bad.key, []);
  }

  const known = new Set(weaverPlans.map((w) => w.code));
  const skuRows = new Map<string, number>();
  const plans: ProductPlan[] = [];
  const rejectedProducts: string[] = [];

  for (const [productCode, rows] of groups) {
    const { plan, errors } = planProduct(rows, {
      weavers: known,
      rejectedWeavers,
      skuRows,
      unreadable: unreadable.get(productCode) ?? [],
    });
    if (plan && errors.length === 0) {
      plans.push(plan);
      continue;
    }
    rejectedProducts.push(productCode);
    for (const error of errors) reject("products.csv", error.row, productCode, error.reason);
  }

  return {
    weavers: weaverPlans,
    products: plans,
    rejections,
    rejectedWeavers: [...rejectedWeavers],
    rejectedProducts,
  };
}
