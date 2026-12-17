// Fits a row of round colour chips on one line. The width of a chip is estimated
// from its label: the picture and padding are fixed, the text grows with length.

const CHIP_FIXED_PX = 62; // 15px padding each side, the 24px swatch and its 8px gap
const CHAR_PX = 8.5; // a generous width for one character at 15px
const GAP_PX = 12;

/** Estimated width of one chip. */
export const chipWidth = (label: string) => CHIP_FIXED_PX + label.length * CHAR_PX;

/** How many of the leading chips fit in `budgetPx` on a single line (always at least one). */
export function chipsThatFit(labels: string[], budgetPx: number): number {
  let used = 0;
  let count = 0;
  for (const label of labels) {
    const next = used + (count > 0 ? GAP_PX : 0) + chipWidth(label);
    if (next > budgetPx) break;
    used = next;
    count += 1;
  }
  return Math.max(count, labels.length > 0 ? 1 : 0);
}
