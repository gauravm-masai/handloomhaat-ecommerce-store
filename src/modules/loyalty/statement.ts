// Plain rules for filtering the points statement by date and by kind of movement. No database.

export const STATEMENT_KINDS = ["EARN", "REDEEM", "RESTORE", "REVERSE", "ADJUST", "EXPIRE"] as const;
export type StatementKind = (typeof STATEMENT_KINDS)[number];

export type StatementQuery = { from: string; to: string; kind: StatementKind | "" };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const IST_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

/** Reads the address bar. Anything unexpected means "no filter". */
export function readStatementQuery(raw: Record<string, string | string[] | undefined>): StatementQuery {
  const kind = one(raw.kind);
  return {
    from: DAY.test(one(raw.from)) ? one(raw.from) : "",
    to: DAY.test(one(raw.to)) ? one(raw.to) : "",
    kind: (STATEMENT_KINDS as readonly string[]).includes(kind) ? (kind as StatementKind) : "",
  };
}

/** Keeps the rows inside the dates (India calendar days, both ends included) and of the chosen kind. */
export function filterStatement<T extends { at: Date; kind: string }>(rows: T[], q: StatementQuery): T[] {
  return rows.filter((r) => {
    const day = IST_DAY.format(r.at);
    return (!q.from || day >= q.from) && (!q.to || day <= q.to) && (!q.kind || r.kind === q.kind);
  });
}

export const hasStatementFilter = (q: StatementQuery) => q.from !== "" || q.to !== "" || q.kind !== "";
