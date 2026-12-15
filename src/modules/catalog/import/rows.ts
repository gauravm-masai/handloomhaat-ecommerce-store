// Rows from different batch folders are numbered together so the planner can
// treat them as one file. A batch's row N becomes (batch number × 1,000,000 +
// N); the report turns it back into "batch-2 products.csv row 5".

const SPAN = 1_000_000;

export const encodeRow = (batchNumber: number, row: number): number => batchNumber * SPAN + row;

export function decodeRow(encoded: number): { batchNumber: number; row: number } {
  return { batchNumber: Math.floor(encoded / SPAN), row: encoded % SPAN };
}

/** Rewrites every "row 2000005" in a message as "batch-2 row 5". */
export function humaniseRows(text: string): string {
  return text.replace(/\brow (\d{7,})\b/g, (_whole, digits: string) => {
    const { batchNumber, row } = decodeRow(Number(digits));
    return `batch-${batchNumber} row ${row}`;
  });
}
