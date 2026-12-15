import { parse } from "csv-parse/sync";

export interface CsvRow {
  /** Spreadsheet row number: the header is row 1. */
  row: number;
  cells: Record<string, string>;
}

export interface CsvResult {
  rows: CsvRow[];
  /** Rows that could not be read at all. `key` is the first cell, the product or weaver code. */
  badRows: { row: number; key: string; reason: string }[];
  /** The whole file is unusable (bad header or not CSV). Nothing from it is loaded. */
  fatal: string | null;
}

const failed = (fatal: string): CsvResult => ({ rows: [], badRows: [], fatal });

export function readCsv(text: string, expected: readonly string[]): CsvResult {
  let records: string[][];
  try {
    records = parse(text, {
      bom: true,
      trim: true,
      relax_column_count: true,
      skip_empty_lines: false,
    }) as string[][];
  } catch (error) {
    return failed(
      `could not read the file as CSV (${error instanceof Error ? error.message : "unknown error"})`,
    );
  }

  const header = records[0];
  if (!header) return failed("the file is empty");

  const missing = expected.filter((name) => !header.includes(name));
  const unknown = header.filter((name) => !expected.includes(name));
  const repeated = header.filter((name, i) => header.indexOf(name) !== i);
  if (missing.length || unknown.length || repeated.length) {
    const parts = [
      missing.length ? `missing columns: ${missing.join(", ")}` : "",
      unknown.length ? `unknown columns: ${unknown.join(", ")}` : "",
      repeated.length ? `repeated columns: ${repeated.join(", ")}` : "",
    ].filter(Boolean);
    return failed(`the header is wrong (${parts.join("; ")})`);
  }

  const rows: CsvRow[] = [];
  const badRows: CsvResult["badRows"] = [];
  records.slice(1).forEach((record, index) => {
    const row = index + 2;
    if (record.every((cell) => cell === "")) return; // blank line
    if (record.length !== header.length) {
      badRows.push({
        row,
        key: record[0] ?? "",
        reason: `has ${record.length} columns, the header has ${header.length}`,
      });
      return;
    }
    rows.push({ row, cells: Object.fromEntries(header.map((name, i) => [name, record[i] ?? ""])) });
  });

  return { rows, badRows, fatal: null };
}
