// Finds the batch folders under the catalogue folder and reads their files.
// Nothing here is hard coded to a number of batches, products or images: a
// folder named batch-<number> that holds products.csv is a batch.
//
// Per batch:
//   products.csv                   the products and SKUs
//   weavers.csv, new-weavers.csv   weaver lists; every one found is added to one combined list
//   weaver-references.csv          lookups of weavers defined in a weaver list
//   image-audit.csv                one row per baseline picture: size, checksum
//   all-views/manifest.csv         one row per generated size of each picture
//   images/                        the baseline pictures and weaver portfolio photos
//   all-views/                     the generated sizes, laid out as the manifest says

import { parse } from "csv-parse/sync";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { PRODUCT_COLUMNS, WEAVER_COLUMNS } from "./columns";
import { readCsv, type CsvResult } from "./csv";
import { UserError } from "./errors";
import { encodeRow } from "./rows";

export type Batch = { name: string; number: number; dir: string };

export type AuditRow = {
  batch: string;
  productCode: string;
  view: string;
  file: string;
  sourceWidth: number;
  sourceHeight: number;
  exportWidth: number;
  exportHeight: number;
  enlarged: boolean;
  bytes: number;
  sha256: string;
};

export type ManifestRow = {
  batch: string;
  productCode: string;
  view: string;
  sourceFile: string;
  sourceSha256: string;
  variant: string;
  path: string;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
};

export type Reference = { batch: string; row: number; code: string; name: string; state: string };

export type Problem = { where: string; reason: string };

export type Source = {
  root: string;
  batches: Batch[];
  /** The first batch that holds a weaver list (its first one, for messages). */
  masterBatch: Batch | null;
  products: CsvResult;
  weavers: CsvResult;
  /** Which batch each product's row came from. */
  productBatch: Map<string, Set<string>>;
  audit: Map<string, AuditRow>;
  manifest: Map<string, ManifestRow[]>;
  references: Reference[];
  /** Missing or unreadable files. These stop the run. */
  problems: Problem[];
};

/** The key for an audit or manifest row: pictures are named per batch. */
export const assetKey = (batch: string, file: string) => `${batch}|${file}`;

const BATCH_NAME = /^batch-(\d+)$/;

export async function discoverBatches(root: string): Promise<Batch[]> {
  let names: string[];
  try {
    names = await readdir(root);
  } catch {
    throw new UserError(`the catalogue folder was not found: ${root}`);
  }
  const batches: Batch[] = [];
  for (const name of names) {
    const match = BATCH_NAME.exec(name);
    if (!match) continue;
    const dir = path.join(root, name);
    if (!(await stat(dir)).isDirectory()) continue;
    batches.push({ name, number: Number(match[1]), dir });
  }
  return batches.sort((a, b) => a.number - b.number);
}

async function readText(file: string): Promise<string | null> {
  try {
    return await readFile(file, "utf8");
  } catch {
    return null;
  }
}

/** A table keyed by header names. Extra columns are allowed; missing required ones are not. */
function readTable(text: string, required: readonly string[]): { rows: Record<string, string>[]; error: string | null } {
  let records: string[][];
  try {
    records = parse(text, { bom: true, trim: true, relax_column_count: true, skip_empty_lines: true }) as string[][];
  } catch (error) {
    return { rows: [], error: `could not read as CSV (${error instanceof Error ? error.message : "unknown error"})` };
  }
  const header = records[0] ?? [];
  const missing = required.filter((name) => !header.includes(name));
  if (missing.length) return { rows: [], error: `missing columns: ${missing.join(", ")}` };
  return {
    rows: records.slice(1).map((record) => Object.fromEntries(header.map((name, i) => [name, record[i] ?? ""]))),
    error: null,
  };
}

const num = (value: string | undefined): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
};

export async function loadSource(root: string): Promise<Source> {
  const batches = await discoverBatches(root);
  const problems: Problem[] = [];
  const products: CsvResult = { rows: [], badRows: [], fatal: null };
  const weavers: CsvResult = { rows: [], badRows: [], fatal: null };
  const productBatch = new Map<string, Set<string>>();
  const audit = new Map<string, AuditRow>();
  const manifest = new Map<string, ManifestRow[]>();
  const references: Reference[] = [];
  const fatals: string[] = [];
  let masterBatch: Batch | null = null;

  if (batches.length === 0) problems.push({ where: root, reason: "no batch-<number> folders were found" });

  for (const batch of batches) {
    const file = (...parts: string[]) => path.join(batch.dir, ...parts);

    // products.csv: required in every batch.
    const productsText = await readText(file("products.csv"));
    if (productsText === null) {
      problems.push({ where: `${batch.name}/products.csv`, reason: "is missing" });
    } else {
      const csv = readCsv(productsText, PRODUCT_COLUMNS);
      if (csv.fatal) fatals.push(`${batch.name}/products.csv: ${csv.fatal}`);
      for (const row of csv.rows) {
        const key = row.cells.product_code ?? "";
        products.rows.push({ row: encodeRow(batch.number, row.row), cells: row.cells });
        if (key) productBatch.set(key, new Set([...(productBatch.get(key) ?? []), batch.name]));
      }
      for (const bad of csv.badRows) {
        products.badRows.push({ ...bad, row: encodeRow(batch.number, bad.row) });
      }
    }

    // weavers.csv: the master list. Only one batch may have it.
    for (const listName of ["weavers.csv", "new-weavers.csv"]) {
      const weaversText = await readText(file(listName));
      if (weaversText === null) continue;
      masterBatch ??= batch;
      const csv = readCsv(weaversText, WEAVER_COLUMNS);
      if (csv.fatal) fatals.push(`${batch.name}/${listName}: ${csv.fatal}`);
      weavers.rows.push(...csv.rows.map((r) => ({ ...r, row: encodeRow(batch.number, r.row) })));
      weavers.badRows.push(...csv.badRows.map((r) => ({ ...r, row: encodeRow(batch.number, r.row) })));
    }

    // weaver-references.csv: lookups only.
    const referencesText = await readText(file("weaver-references.csv"));
    if (referencesText !== null) {
      const table = readTable(referencesText, ["weaver_code", "name", "state"]);
      if (table.error) problems.push({ where: `${batch.name}/weaver-references.csv`, reason: table.error });
      table.rows.forEach((r, i) =>
        references.push({ batch: batch.name, row: i + 2, code: r.weaver_code ?? "", name: r.name ?? "", state: r.state ?? "" }),
      );
    }

    // image-audit.csv
    const auditText = await readText(file("image-audit.csv"));
    if (auditText === null) {
      problems.push({ where: `${batch.name}/image-audit.csv`, reason: "is missing" });
    } else {
      const table = readTable(auditText, [
        "product_code", "view", "file", "source_width", "source_height", "export_width", "export_height", "enlarged", "bytes", "sha256",
      ]);
      if (table.error) problems.push({ where: `${batch.name}/image-audit.csv`, reason: table.error });
      for (const r of table.rows) {
        audit.set(assetKey(batch.name, r.file ?? ""), {
          batch: batch.name,
          productCode: r.product_code ?? "",
          view: r.view ?? "",
          file: r.file ?? "",
          sourceWidth: num(r.source_width),
          sourceHeight: num(r.source_height),
          exportWidth: num(r.export_width),
          exportHeight: num(r.export_height),
          enlarged: (r.enlarged ?? "").toLowerCase() === "yes",
          bytes: num(r.bytes),
          sha256: r.sha256 ?? "",
        });
      }
    }

    // all-views/manifest.csv
    const manifestText = await readText(file("all-views", "manifest.csv"));
    if (manifestText === null) {
      problems.push({ where: `${batch.name}/all-views/manifest.csv`, reason: "is missing" });
    } else {
      const table = readTable(manifestText, ["product_code", "view", "source", "source_sha256", "variant", "path", "width", "height", "bytes", "sha256"]);
      if (table.error) problems.push({ where: `${batch.name}/all-views/manifest.csv`, reason: table.error });
      for (const r of table.rows) {
        const key = assetKey(batch.name, r.source ?? "");
        manifest.set(key, [
          ...(manifest.get(key) ?? []),
          {
            batch: batch.name,
            productCode: r.product_code ?? "",
            view: r.view ?? "",
            sourceFile: r.source ?? "",
            sourceSha256: r.source_sha256 ?? "",
            variant: r.variant ?? "",
            path: r.path ?? "",
            width: num(r.width),
            height: num(r.height),
            bytes: num(r.bytes),
            sha256: r.sha256 ?? "",
          },
        ]);
      }
    }
  }

  if (batches.length > 0 && !masterBatch) {
    problems.push({ where: root, reason: "no batch has weavers.csv or new-weavers.csv (a weaver list)" });
  }
  for (const fatal of fatals) problems.push({ where: fatal.split(": ")[0] ?? fatal, reason: fatal.split(": ").slice(1).join(": ") });

  return { root, batches, masterBatch, products, weavers, productBatch, audit, manifest, references, problems };
}
