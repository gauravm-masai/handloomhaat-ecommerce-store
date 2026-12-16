// Checks every picture a plan needs against the files on disk, the image
// audit and the manifest, and builds the pictures to store. A product or
// weaver with any bad picture is dropped from the plan and reported.
//
// Pure of the database and storage: it only reads files.

import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import {
  PROCESSING_VERSION,
  VARIATION_FILES,
  VARIATION_NAMES,
  VARIATION_SIZES,
  type VariationName,
} from "@/modules/media/image-config";
import { baseKey as makeBaseKey, identifierOf, masterKey as makeMasterKey, versionHashOf } from "@/modules/media/image-keys";
import { inspectMaster, ImageRejected, type PreparedImage, type VariationFile } from "@/modules/media/image-service";
import { processProductImage } from "@/modules/media/image-processor";
import { humaniseRows } from "./rows";
import { mapLimit } from "./pool";
import type { Plan, Rejection } from "./plan";
import { assetKey, type ManifestRow, type Source } from "./source";

export type ImageRole = "FRONT" | "DETAIL" | "OTHER";

/** What the importer stores for one product picture. */
export type ProductAsset = {
  batch: string;
  file: string;
  role: ImageRole;
  prepared: PreparedImage;
  sourceWidth: number;
  sourceHeight: number;
  enlarged: boolean;
};

/** What the importer stores for one weaver portfolio photo. */
export type PortfolioAsset = {
  file: string;
  prepared: PreparedImage;
  sourceWidth: number;
  sourceHeight: number;
};

export type AssetReport = {
  plan: Plan;
  products: Map<string, ProductAsset>; // assetKey(batch, file)
  /** The same pictures by product code, then file name. */
  byProduct: Map<string, Map<string, ProductAsset>>;
  portfolio: Map<string, PortfolioAsset>; // portfolio file
  warnings: string[];
  stats: {
    productImages: number;
    portfolioImages: number;
    variations: number;
    webpVariations: number;
    tryOnVariations: number;
    bytesDerivatives: number;
    bytesMasters: number;
  };
};

const CONCURRENCY = 8;

const hashFile = (file: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", () => resolve(hash.digest("hex")))
      .on("error", reject);
  });

const NAME_OF_FILE = new Map(VARIATION_NAMES.map((name) => [VARIATION_FILES[name].file, name]));

const ROLE: Record<string, ImageRole> = { front: "FRONT", detail: "DETAIL" };

const lazyFile = (absPath: string) => () => readFile(absPath);

/** Cached facts about one file, so a file listed twice is read once. */
type FileFacts = { sha256: string; bytes: number; width: number; height: number; format: string } | { error: string };

export async function checkAssets(plan: Plan, source: Source): Promise<AssetReport> {
  const facts = new Map<string, Promise<FileFacts>>();
  const factsOf = (absPath: string): Promise<FileFacts> => {
    let known = facts.get(absPath);
    if (!known) {
      known = (async () => {
        try {
          const [sha256, info, meta] = await Promise.all([hashFile(absPath), stat(absPath), sharp(absPath).metadata()]);
          return { sha256, bytes: info.size, width: meta.width ?? 0, height: meta.height ?? 0, format: meta.format ?? "" };
        } catch {
          return { error: "is missing or is not a readable image" };
        }
      })();
      facts.set(absPath, known);
    }
    return known;
  };

  const rejections: Rejection[] = [...plan.rejections];
  const rejectedWeavers = [...plan.rejectedWeavers];
  const rejectedProducts = [...plan.rejectedProducts];
  const warnings: string[] = [];
  const productAssets = new Map<string, ProductAsset>();
  const portfolioAssets = new Map<string, PortfolioAsset>();
  const batchDir = new Map(source.batches.map((b) => [b.name, b.dir]));

  // ───────────── Weavers: master list plus portfolio photos ─────────────
  const byNumber = new Map(source.batches.map((b) => [b.number, b]));
  /** Each weaver's own batch: where its list was found. Its photos are in images/ or maker-images/ there. */
  const ownerOf = new Map(plan.weavers.map((w) => [w.code, byNumber.get(Math.floor(w.row / 1_000_000))]));
  const weavers: Plan["weavers"] = [];
  const portfolioFiles = [...new Set(plan.weavers.flatMap((w) => w.portfolio.map((p) => p.file)))];
  const portfolioResult = new Map<string, PortfolioAsset | string>();
  // Portfolio photos too small for some sizes, grouped by what could be made.
  const portfolioGroups = new Map<string, string[]>();
  await mapLimit(portfolioFiles, CONCURRENCY, async (file) => {
    const ownerCode = plan.weavers.find((w) => w.portfolio.some((p) => p.file === file))?.code ?? "";
    const home = ownerOf.get(ownerCode);
    if (!home) return portfolioResult.set(file, "has no weaver batch");
    let bytes: Buffer | null = null;
    for (const folder of ["images", "maker-images"]) {
      try {
        bytes = await readFile(path.join(home.dir, folder, file));
        break;
      } catch {
        /* try the next folder */
      }
    }
    if (!bytes) return portfolioResult.set(file, `not found in ${home.name}/images or maker-images`);
    try {
      const info = await inspectMaster(bytes, file);
      const processed = await processProductImage(bytes, { fit: "cover" });
      const identifier = identifierOf(file);
      // The folder name comes from the original's checksum, as for a manager's upload.
      const checksum = createHash("sha256").update(bytes).digest("hex");
      const versionHash = versionHashOf(checksum);
      const owner = plan.weavers.find((w) => w.portfolio.some((p) => p.file === file))?.code ?? "";
      const base = makeBaseKey("weavers", owner, identifier, versionHash);
      const variations: VariationFile[] = processed.variants.map((v) => ({
        name: v.name as VariationName,
        width: v.width,
        height: v.height,
        mimeType: v.contentType,
        sizeBytes: v.sizeBytes,
        checksum: createHash("sha256").update(v.buffer).digest("hex"),
        read: async () => v.buffer,
      }));
      if (variations.length === 0) return portfolioResult.set(file, `is ${info.width}×${info.height} pixels, too small for any size`);
      if (processed.warnings.length) {
        const made = processed.variants.map((v) => v.name).join(", ");
        const group = `${info.width}×${info.height} → ${made}`;
        portfolioGroups.set(group, [...(portfolioGroups.get(group) ?? []), file]);
      }
      portfolioResult.set(file, {
        file,
        sourceWidth: info.width,
        sourceHeight: info.height,
        prepared: {
          owner: "weavers",
          ownerCode: owner,
          identifier,
          versionHash,
          baseKey: base,
          masterKey: makeMasterKey(base, file),
          master: {
            fileName: file,
            width: info.width,
            height: info.height,
            mimeType: info.mimeType,
            sizeBytes: bytes.length,
            checksum,
            read: async () => bytes,
          },
          variations,
          processingVersion: PROCESSING_VERSION,
          warnings: processed.warnings,
        },
      });
    } catch (error) {
      portfolioResult.set(file, error instanceof ImageRejected ? error.message : "could not be processed");
    }
  });

  for (const [group, files] of [...portfolioGroups].sort()) {
    warnings.push(`${files.length} portfolio photos are too small for every size (never enlarged); ${group}`);
  }

  for (const weaver of plan.weavers) {
    const problems: string[] = [];
    for (const { file } of weaver.portfolio) {
      const result = portfolioResult.get(file);
      if (typeof result === "string") problems.push(`portfolio_image_files: ${file} ${result}`);
      else if (result) portfolioAssets.set(`${weaver.code}|${file}`, result);
    }
    if (problems.length) {
      rejections.push({ file: "weavers.csv", row: weaver.row, key: weaver.code, reason: problems.join("; ") });
      rejectedWeavers.push(weaver.code);
    } else {
      weavers.push(weaver);
    }
  }
  // Each asset is built once per file, with the first owner's code. A photo shared by two weavers is reported.
  const photoOwners = new Map<string, string>();
  for (const w of weavers) {
    for (const { file } of w.portfolio) {
      const first = photoOwners.get(file);
      if (first && first !== w.code) warnings.push(`portfolio ${file} is used by both ${first} and ${w.code}`);
      else photoOwners.set(file, w.code);
    }
  }

  // ───────────── Products ─────────────
  const keptWeavers = new Set(weavers.map((w) => w.code));
  const products: Plan["products"] = [];

  for (const product of plan.products) {
    const problems: string[] = [];
    const batches = [...(source.productBatch.get(product.code) ?? [])];
    if (!keptWeavers.has(product.weaverCode)) {
      problems.push(`weaver_code: ${product.weaverCode} was not accepted, see the weaver report`);
    }
    if (batches.length !== 1) {
      problems.push(`product_code appears in ${batches.length} batches (${batches.join(", ")}); a product belongs to one batch`);
    }
    const batch = batches[0] ?? "";
    const dir = batchDir.get(batch) ?? "";
    const added: [string, ProductAsset][] = [];

    for (const image of product.images) {
      const label = `image_files: ${image.file}`;
      const key = assetKey(batch, image.file);
      const audit = source.audit.get(key);
      if (!audit) {
        problems.push(`${label} is not in ${batch}/image-audit.csv`);
        continue;
      }
      if (audit.productCode !== product.code) {
        problems.push(`${label} is listed in the audit for ${audit.productCode}`);
        continue;
      }
      const facts = await factsOf(path.join(dir, "images", image.file));
      if ("error" in facts) {
        problems.push(`${label} ${facts.error} (${batch}/images)`);
        continue;
      }
      if (facts.sha256 !== audit.sha256) problems.push(`${label} checksum does not match the audit`);
      if (facts.bytes !== audit.bytes) problems.push(`${label} is ${facts.bytes} bytes; the audit says ${audit.bytes}`);
      if (facts.width !== audit.exportWidth || facts.height !== audit.exportHeight) {
        problems.push(`${label} is ${facts.width}×${facts.height}; the audit says ${audit.exportWidth}×${audit.exportHeight}`);
      }
      if (Math.min(facts.width, facts.height) < 200) problems.push(`${label} is only ${facts.width}×${facts.height} pixels`);

      // Manifest: every size, with the right pixels, bytes and checksum.
      const rows = source.manifest.get(key) ?? [];
      const bySize = new Map<VariationName, ManifestRow>();
      const identifier = identifierOf(image.file);
      let folder: string | null = null;
      for (const row of rows) {
        const name = NAME_OF_FILE.get(row.path.split("/").pop() ?? "");
        if (!name || VARIATION_NAMES.indexOf(row.variant as VariationName) < 0 || name !== row.variant) {
          problems.push(`${label}: manifest row "${row.variant}" has path ${row.path} that does not match`);
          continue;
        }
        if (bySize.has(name)) {
          problems.push(`${label}: manifest lists ${name} twice`);
          continue;
        }
        const parts = row.path.split("/");
        const hashPart = parts[3] ?? "";
        if (parts.length !== 5 || parts[0] !== "products" || parts[1] !== product.code || parts[2] !== identifier || !/^[0-9a-f]{24}$/.test(hashPart)) {
          problems.push(`${label}: manifest path ${row.path} is not products/${product.code}/${identifier}/<hash>/<size>`);
          continue;
        }
        if (folder !== null && folder !== hashPart) problems.push(`${label}: manifest uses two version hashes`);
        folder = hashPart;
        if (row.sourceSha256 !== audit.sha256) problems.push(`${label}: manifest source checksum differs from the audit (${name})`);
        bySize.set(name, row);
      }
      const expectedNames = VARIATION_NAMES.filter((n) => n !== "try-on");
      for (const name of expectedNames) if (!bySize.has(name)) problems.push(`${label}: manifest has no ${name} size`);
      const hasTryOn = bySize.has("try-on");
      if (image.isTryOn && !hasTryOn) problems.push(`${label}: designated for try-on but the manifest has no try-on file`);
      if (!image.isTryOn && hasTryOn) problems.push(`${label}: has a try-on file but is not the try_on_image_file`);

      const variations: VariationFile[] = [];
      await mapLimit([...bySize.entries()], 4, async ([name, row]) => {
        const absPath = path.join(dir, "all-views", ...row.path.split("/"));
        const f = await factsOf(absPath);
        if ("error" in f) return void problems.push(`${label}: ${name} file ${f.error}`);
        const want = VARIATION_SIZES[name];
        if (row.width !== want.width || row.height !== want.height) {
          return void problems.push(`${label}: ${name} is ${row.width}×${row.height} in the manifest; expected ${want.width}×${want.height}`);
        }
        if (f.width !== row.width || f.height !== row.height) {
          return void problems.push(`${label}: ${name} file is ${f.width}×${f.height}; the manifest says ${row.width}×${row.height}`);
        }
        if (f.format !== (name === "try-on" ? "jpeg" : "webp")) return void problems.push(`${label}: ${name} file is ${f.format}`);
        if (f.sha256 !== row.sha256) return void problems.push(`${label}: ${name} checksum does not match the manifest`);
        if (f.bytes !== row.bytes) return void problems.push(`${label}: ${name} is ${f.bytes} bytes; the manifest says ${row.bytes}`);
        variations.push({
          name,
          width: row.width,
          height: row.height,
          mimeType: VARIATION_FILES[name].mimeType,
          sizeBytes: f.bytes,
          checksum: f.sha256,
          read: lazyFile(absPath),
        });
      });
      variations.sort((a, b) => VARIATION_NAMES.indexOf(a.name) - VARIATION_NAMES.indexOf(b.name));

      if (folder) {
        const base = makeBaseKey("products", product.code, identifier, folder);
        added.push([
          key,
          {
            batch,
            file: image.file,
            role: ROLE[audit.view] ?? "OTHER",
            sourceWidth: audit.sourceWidth,
            sourceHeight: audit.sourceHeight,
            enlarged: audit.enlarged,
            prepared: {
              owner: "products",
              ownerCode: product.code,
              identifier,
              versionHash: folder,
              baseKey: base,
              masterKey: makeMasterKey(base, image.file),
              master: {
                fileName: image.file,
                width: facts.width,
                height: facts.height,
                mimeType: "image/jpeg",
                sizeBytes: facts.bytes,
                checksum: facts.sha256,
                read: lazyFile(path.join(dir, "images", image.file)),
              },
              variations,
              processingVersion: PROCESSING_VERSION,
              warnings: [],
            },
          },
        ]);
      }
    }

    if (product.tryOnAllowed && !product.images.some((i) => i.isTryOn)) {
      problems.push("try_on_allowed is yes but no picture is designated for try-on");
    }

    if (problems.length) {
      rejections.push({ file: "products.csv", row: product.rows[0] ?? null, key: product.code, reason: problems.join("; ") });
      rejectedProducts.push(product.code);
    } else {
      products.push(product);
      for (const [key, asset] of added) productAssets.set(key, asset);
    }
  }

  // ───────────── Cross checks and warnings ─────────────
  for (const ref of source.references) {
    const known = plan.weavers.find((w) => w.code === ref.code);
    if (!known) {
      rejections.push({
        file: "weavers.csv",
        row: null,
        key: ref.code,
        reason: `${ref.batch}/weaver-references.csv row ${ref.row} names a weaver that is not in the master list`,
      });
    } else if (known.name !== ref.name || known.state !== ref.state) {
      rejections.push({
        file: "weavers.csv",
        row: null,
        key: ref.code,
        reason: `${ref.batch}/weaver-references.csv row ${ref.row} says "${ref.name}, ${ref.state}" but the master list says "${known.name}, ${known.state}"`,
      });
    }
  }

  const enlarged = [...productAssets.values()].filter((a) => a.enlarged);
  if (enlarged.length) {
    const smallest = enlarged.reduce((a, b) => (b.sourceWidth * b.sourceHeight < a.sourceWidth * a.sourceHeight ? b : a));
    warnings.push(
      `${enlarged.length} of ${productAssets.size} product pictures were enlarged from a smaller source (smallest ${smallest.sourceWidth}×${smallest.sourceHeight}); source sizes are kept on each picture`,
    );
  }

  const all = [...productAssets.values()];
  const variationCount = all.reduce((n, a) => n + a.prepared.variations.length, 0);
  const tryOn = all.reduce((n, a) => n + a.prepared.variations.filter((v) => v.name === "try-on").length, 0);
  const portfolio = [...portfolioAssets.values()];

  return {
    plan: {
      weavers,
      products,
      rejections: rejections.map((r) => ({ ...r, reason: humaniseRows(r.reason) })),
      rejectedWeavers,
      rejectedProducts,
    },
    products: productAssets,
    byProduct: new Map(
      products.map((p) => [
        p.code,
        new Map(p.images.flatMap((i) => {
          const asset = [...(source.productBatch.get(p.code) ?? [])].map((b) => productAssets.get(assetKey(b, i.file))).find(Boolean);
          return asset ? [[i.file, asset] as const] : [];
        })),
      ]),
    ),
    portfolio: portfolioAssets,
    warnings,
    stats: {
      productImages: all.length,
      portfolioImages: portfolio.length,
      variations: variationCount,
      webpVariations: variationCount - tryOn,
      tryOnVariations: tryOn,
      bytesDerivatives:
        all.reduce((n, a) => n + a.prepared.variations.reduce((m, v) => m + v.sizeBytes, 0), 0) +
        portfolio.reduce((n, a) => n + a.prepared.variations.reduce((m, v) => m + v.sizeBytes, 0), 0),
      bytesMasters: all.reduce((n, a) => n + a.prepared.master.sizeBytes, 0) + portfolio.reduce((n, a) => n + a.prepared.master.sizeBytes, 0),
    },
  };
}
