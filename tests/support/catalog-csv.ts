// Small synthetic catalogue rows for the import tests. No real catalogue data.

import { PRODUCT_COLUMNS, WEAVER_COLUMNS } from "@/modules/catalog/import/columns";
import { readCsv, type CsvResult } from "@/modules/catalog/import/csv";

const cell = (value: string) => (/[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

export function toCsv(columns: readonly string[], rows: Record<string, string>[]): string {
  return [
    columns.join(","),
    ...rows.map((row) => columns.map((column) => cell(row[column] ?? "")).join(",")),
  ].join("\n");
}

export const weaverRow = (over: Record<string, string> = {}): Record<string, string> => ({
  weaver_code: "WT1",
  name: "Test Weaver One",
  location: "Testpur",
  state: "Tamil Nadu",
  specialities: "Kanjeevaram|Korvai",
  story: "A fictional maker for tests.",
  portfolio_image_files: "wt1-1.jpg",
  portfolio_alt_texts: "A loom",
  portfolio_captions: "On the loom",
  image_credit: "Test",
  ...over,
});

export const productRow = (over: Record<string, string> = {}): Record<string, string> => ({
  product_code: "PT1",
  sku: "PT1-RED",
  name: "Test Kanjeevaram Saree",
  category: "Test Sarees > Test Silk",
  collections: "Test Edit|Test Picks",
  member_only: "no",
  product_type: "saree",
  craft: "Handloom weaving",
  weave: "Kanjeevaram",
  state: "Tamil Nadu",
  region: "South India",
  fabric: "Silk",
  occasion: "Wedding",
  colour: "Red",
  size: "",
  price_inr: "18500",
  description: "A test saree.",
  weaver_code: "WT1",
  image_files: "pt1-1.jpg|pt1-2.jpg",
  image_alt_texts: "Front|Back",
  image_credit: "Test",
  try_on_image_file: "pt1-1.jpg",
  stitching_allowed: "yes",
  custom_colour_allowed: "yes",
  try_on_allowed: "yes",
  stitch_designs: "Classic",
  stitch_necklines: "Round|Boat",
  stitch_sleeves: "Sleeveless|Short",
  stitch_linings: "Cotton",
  ...over,
});

export const productsCsv = (rows: Record<string, string>[]): CsvResult =>
  readCsv(toCsv(PRODUCT_COLUMNS, rows), PRODUCT_COLUMNS);

export const weaversCsv = (rows: Record<string, string>[]): CsvResult =>
  readCsv(toCsv(WEAVER_COLUMNS, rows), WEAVER_COLUMNS);
