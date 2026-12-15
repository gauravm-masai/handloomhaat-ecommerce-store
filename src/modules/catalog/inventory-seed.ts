// Demonstration stock for development. Kept apart from the import: the
// catalogue files carry no stock, so these numbers are invented and every row
// is marked dev_seed. The same SKUs always get the same numbers.
//
// Scenarios covered on purpose:
//   - most SKUs well stocked
//   - some low (1 to 3 left)
//   - a few out of stock, always one size of a multi-size product or a plain
//     single-SKU piece, so a product page can show "this size is gone"
//   - member-only, customisable, try-on and stitching products always in stock,
//     so those demos never hit an empty shelf

import { createHash } from "node:crypto";

export type StockInput = {
  sku: string;
  productCode: string;
  sizeCount: number;
  protectedProduct: boolean;
};

export type StockRow = { sku: string; onHand: number; lowStockAt: number; scenario: "available" | "low" | "out" };

export const LOW_STOCK_AT = 3;

/** A stable number from 0 to 99 for a SKU. */
const bucketOf = (sku: string): number => createHash("sha256").update(`stock:${sku}`).digest().readUInt16BE(0) % 100;

export function planInventory(items: StockInput[]): StockRow[] {
  return items.map((item) => {
    const bucket = bucketOf(item.sku);
    if (!item.protectedProduct && bucket < 5) return { sku: item.sku, onHand: 0, lowStockAt: LOW_STOCK_AT, scenario: "out" };
    if (bucket < 16) {
      return { sku: item.sku, onHand: 1 + (bucket % 3), lowStockAt: LOW_STOCK_AT, scenario: "low" };
    }
    return { sku: item.sku, onHand: 15 + (bucket % 30), lowStockAt: LOW_STOCK_AT, scenario: "available" };
  });
}

export function summarise(rows: StockRow[]): Record<StockRow["scenario"], number> {
  return rows.reduce(
    (sum, row) => ({ ...sum, [row.scenario]: sum[row.scenario] + 1 }),
    { available: 0, low: 0, out: 0 },
  );
}
