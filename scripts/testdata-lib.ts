// Shared helpers for the demo data scripts: CSV reading and stable IDs.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const DIR = "data/test/HH-CSV";
export type Row = Record<string, string>;

/** UTF-8 (with BOM) CSV with a header row and quoted text. Every value stays a string. */
export function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}
export const loadCsv = (name: string) => parseCsv(readFileSync(`${DIR}/${name}.csv`, "utf8"));

export const num = (v: string) => (v === "" ? 0 : Number(v));
export const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);
export function groupBy<T>(a: T[], f: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of a) { const k = f(x); const l = m.get(k); if (l) l.push(x); else m.set(k, [x]); }
  return m;
}
export const tally = <T,>(a: T[], f: (x: T) => string) => Object.fromEntries([...groupBy(a, f)].map(([k, v]) => [k, v.length]));
export const show = (o: object) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(", ");
export const chunks = <T,>(a: T[], size: number): T[][] => Array.from({ length: Math.ceil(a.length / size) }, (_, i) => a.slice(i * size, i * size + size));

/**
 * A stable UUID for a fixture key (version 5 style, one fixed namespace). The same key always gives the same ID, so
 * a rerun finds its own rows and adds nothing, and nothing else in the database can collide with them.
 */
const NAMESPACE = createHash("sha1").update("handloomhaat-demo-fixtures-v1").digest().subarray(0, 16);
export function fixtureId(model: string, key: string): string {
  const h = createHash("sha1").update(NAMESPACE).update(`${model}:${key}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}
