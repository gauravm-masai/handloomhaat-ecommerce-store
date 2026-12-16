// The reporting calendar: complete India-time days, compared with the same number
// of days just before. Pure, so it is tested with a fixed clock.

const DAY = 86_400_000;
export const MAX_DAYS = 366;
export const PRESETS = [7, 30, 0] as const; // 0 is today, still running

export type Range = { from: string; to: string };
export type Period = Range & {
  previous: Range;
  /** Today is part of the period, so its figures are not final. */
  live: boolean;
  preset: (typeof PRESETS)[number] | null;
  /** Why the typed dates were not used. The last 30 days are shown instead. */
  problem: "incomplete" | "reversed" | "future" | "long" | null;
};

export type PeriodQuery = { days?: string; from?: string; to?: string };

/** A calendar date some days before or after another. */
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** How many days from the first date to the last, counting both. */
const span = (from: string, to: string) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY + 1;

export const daysIn = ({ from, to }: Range) => Array.from({ length: span(from, to) }, (_, i) => addDays(from, i));

const isDate = (value: string | undefined): value is string => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) return false;
  return addDays(value, 0) === value; // refuses 31 February
};

const build = (from: string, to: string, today: string, preset: Period["preset"], problem: Period["problem"]): Period => {
  const length = span(from, to);
  return { from, to, preset, problem, live: to === today, previous: { from: addDays(from, -length), to: addDays(from, -1) } };
};

const quick = (days: (typeof PRESETS)[number], today: string, problem: Period["problem"] = null) =>
  days === 0 ? build(today, today, today, 0, problem) : build(addDays(today, -days), addDays(today, -1), today, days, problem);

/** `today` is the India date now. Without dates in the address this is the last 30 complete days. */
export function resolvePeriod({ days, from, to }: PeriodQuery, today: string): Period {
  if (from === undefined && to === undefined) return quick(PRESETS.find((p) => String(p) === days) ?? 30, today);
  if (!isDate(from) || !isDate(to)) return quick(30, today, "incomplete");
  if (from > to) return quick(30, today, "reversed");
  if (to > today) return quick(30, today, "future");
  if (span(from, to) > MAX_DAYS) return quick(30, today, "long");
  return build(from, to, today, null, null);
}

/** The address part that keeps these dates on the next page. Empty for the default. */
export function periodParams(period: Period): Record<string, string> {
  if (period.preset === 30) return {};
  return period.preset === null ? { from: period.from, to: period.to } : { days: String(period.preset) };
}
