// Dates shown to shoppers, as India sees them. Pure display; no calendar maths here.

const IST = "Asia/Kolkata";
const full = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "long", year: "numeric" });
const short = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "short", year: "numeric" });

/** "5 January 2027" */
export const formatDay = (instant: Date) => full.format(instant);
/** "5 Jan 2027" */
export const formatDayShort = (instant: Date) => short.format(instant);
/** A calendar date kept as YYYY-MM-DD, shown without shifting it by a time zone. */
export const formatCalendarDate = (iso: string) => full.format(new Date(`${iso}T12:00:00Z`));
