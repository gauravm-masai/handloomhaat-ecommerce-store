// How long a return request has waited for a person to look at it. Pure, so it is tested directly.
// The 2-day limit is a suggestion, not yet a setting: Human Support can ask for it to become one.

export const REVIEW_OVERDUE_DAYS = 2;
const DAY_MS = 86_400_000;

export function reviewAge(askedAt: Date, now: Date = new Date()) {
  const days = Math.max(0, Math.floor((now.getTime() - askedAt.getTime()) / DAY_MS));
  return { days, overdue: days >= REVIEW_OVERDUE_DAYS, label: days === 0 ? "today" : days === 1 ? "1 day" : `${days} days` };
}
