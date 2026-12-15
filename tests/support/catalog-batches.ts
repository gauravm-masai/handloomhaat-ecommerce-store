// Builds small catalogue batch folders on disk, in the same layout the real
// batches use (products.csv, image-audit.csv, all-views/manifest.csv, images/),
// with real pictures made by the real image processor. Synthetic data only.

import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { PRODUCT_COLUMNS, WEAVER_COLUMNS } from "@/modules/catalog/import/columns";
import { VARIATION_FILES } from "@/modules/media/image-config";
import { identifierOf, versionHashOf } from "@/modules/media/image-keys";
import { processProductImage } from "@/modules/media/image-processor";
import { toCsv } from "./catalog-csv";

const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

const quote = (cells: (string | number)[]) => cells.map((c) => `"${String(c)}"`).join(",");

async function picture(seed: string, width = 1920, height = 2400): Promise<Buffer> {
  // A noisy gradient, so each picture has a different checksum.
  const hue = parseInt(sha(Buffer.from(seed)).slice(0, 2), 16);
  return sharp({ create: { width, height, channels: 3, background: { r: hue, g: 90, b: 200 - (hue % 100) } } })
    .jpeg({ quality: 80 })
    .toBuffer();
}

export type BatchInput = {
  name: string;
  products: Record<string, string>[];
  /** The master weaver list. Only one batch has it. */
  weavers?: Record<string, string>[];
  /** Weaver lookups for batches that do not own the master list. */
  references?: { weaver_code: string; name: string; state: string }[];
};

export type Built = { dir: string; audit: Record<string, string>[]; manifest: Record<string, string>[] };

/** Writes one batch folder under `root`. */
export async function writeBatch(root: string, input: BatchInput): Promise<Built> {
  const dir = path.join(root, input.name);
  await mkdir(path.join(dir, "images"), { recursive: true });
  await mkdir(path.join(dir, "all-views"), { recursive: true });
  await writeFile(path.join(dir, "products.csv"), toCsv(PRODUCT_COLUMNS, input.products));
  if (input.weavers) {
    await writeFile(path.join(dir, "weavers.csv"), toCsv(WEAVER_COLUMNS, input.weavers));
    for (const weaver of input.weavers) {
      for (const file of (weaver.portfolio_image_files ?? "").split("|").filter(Boolean)) {
        await writeFile(path.join(dir, "images", file), await picture(file, 800, 1000));
      }
    }
  }
  if (input.references) {
    await writeFile(path.join(dir, "weaver-references.csv"), toCsv(["weaver_code", "name", "state"], input.references));
  }

  const audit: Record<string, string>[] = [];
  const manifest: Record<string, string>[] = [];
  const done = new Set<string>();
  for (const row of input.products) {
    for (const file of (row.image_files ?? "").split("|").filter(Boolean)) {
      if (done.has(file)) continue;
      done.add(file);
      const bytes = await picture(file);
      await writeFile(path.join(dir, "images", file), bytes);
      const checksum = sha(bytes);
      const view = file.includes("detail") ? "detail" : "front";
      audit.push({
        product_code: row.product_code ?? "", product: row.name ?? "", view, file,
        source_width: "1120", source_height: "1400", export_width: "1920", export_height: "2400",
        enlarged: "yes", bytes: String(bytes.length), sha256: checksum,
      });
      const tryOn = row.try_on_image_file === file;
      const processed = await processProductImage(bytes, { tryOn });
      const folder = `products/${row.product_code}/${identifierOf(file)}/${versionHashOf(checksum)}`;
      for (const variant of processed.variants) {
        const rel = `${folder}/${VARIATION_FILES[variant.name as keyof typeof VARIATION_FILES].file}`;
        await mkdir(path.dirname(path.join(dir, "all-views", rel)), { recursive: true });
        await writeFile(path.join(dir, "all-views", rel), variant.buffer);
        manifest.push({
          product_code: row.product_code ?? "", view, source: file, source_sha256: checksum, variant: variant.name,
          path: rel, width: String(variant.width), height: String(variant.height), bytes: String(variant.buffer.length), sha256: sha(variant.buffer),
        });
      }
    }
  }
  await writeFile(
    path.join(dir, "image-audit.csv"),
    [
      "product_code,product,view,file,source_width,source_height,export_width,export_height,enlarged,bytes,sha256",
      ...audit.map((r) => quote([r.product_code, r.product, r.view, r.file, r.source_width, r.source_height, r.export_width, r.export_height, r.enlarged, r.bytes, r.sha256])),
    ].join("\n"),
  );
  await writeFile(
    path.join(dir, "all-views", "manifest.csv"),
    [
      "product_code,view,source,source_sha256,variant,path,width,height,bytes,sha256",
      ...manifest.map((r) => [r.product_code, r.view, r.source, r.source_sha256, r.variant, r.path, r.width, r.height, r.bytes, r.sha256].join(",")),
    ].join("\n"),
  );
  return { dir, audit, manifest };
}
