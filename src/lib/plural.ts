/** Picks the singular or plural wording and fills in the number, e.g. "1 piece" or "4 pieces". */
export type Plural = { one: string; other: string };

export function pluralise(copy: Plural, n: number): string {
  return (n === 1 ? copy.one : copy.other).replace("{n}", String(n));
}
