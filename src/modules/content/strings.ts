import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/db";

export type StringRow = { key: string; text: string; href: string | null };

export interface Strings {
  /** The text for a key. A missing key is reported and shown as empty, never as the key. */
  text(key: string, values?: Record<string, string | number>): string;
  /** A key that is a link: its label and address. */
  link(key: string): { label: string; href: string };
  /** Every key under a prefix, as one object keyed by the rest of the name. */
  group(prefix: string): Record<string, string>;
}

/** Pure, so it can be tested without a database. */
export function createStrings(rows: StringRow[], onMissing: (key: string) => void = () => {}): Strings {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const find = (key: string) => {
    const row = byKey.get(key);
    if (!row) onMissing(key);
    return row;
  };
  return {
    text(key, values) {
      const text = find(key)?.text ?? "";
      return values ? text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole)) : text;
    },
    link(key) {
      const row = find(key);
      return { label: row?.text ?? "", href: row?.href ?? "#" };
    },
    group(prefix) {
      const start = prefix.endsWith(".") ? prefix : `${prefix}.`;
      return Object.fromEntries(
        rows.filter((row) => row.key.startsWith(start)).map((row) => [row.key.slice(start.length), row.text]),
      );
    },
  };
}

/** One read per request, shared by the header, page and footer. */
export const getStrings = cache(async (): Promise<Strings> => {
  const rows = await getDb().uiString.findMany({ select: { key: true, text: true, href: true } });
  return createStrings(rows, (key) => console.error(`ui_string "${key}" is missing`));
});
