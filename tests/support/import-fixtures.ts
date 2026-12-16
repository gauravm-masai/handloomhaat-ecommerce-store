// Pictures and storage made up in memory, for tests that run the catalogue import.
import { UserError } from "@/modules/catalog/import/errors";
import type { AssetReport, PortfolioAsset, ProductAsset } from "@/modules/catalog/import/assets";
import type { Plan } from "@/modules/catalog/import/plan";
import { VARIATION_FILES, VARIATION_NAMES, PROCESSING_VERSION, type VariationName } from "@/modules/media/image-config";
import { baseKey, masterKey, versionHashOf } from "@/modules/media/image-keys";
import type { PreparedImage, VariationFile } from "@/modules/media/image-service";
import type { MediaStorage } from "@/modules/media/storage";

export function memoryStorage() {
  const objects = new Map<string, string>();
  const k = (bucket: string, key: string) => `${bucket}:${key}`;
  const storage = {
    async list(bucket: string, folder: string) {
      return [...objects].filter(([key]) => key.startsWith(k(bucket, `${folder}/`))).map(([key, body]) => ({ key: key.slice(bucket.length + 1), size: body.length }));
    },
    async upload(bucket: string, key: string, bytes: Buffer) {
      if (key.includes("boom")) throw new UserError(`could not upload ${key}: simulated failure`);
      objects.set(k(bucket, key), bytes.toString());
    },
  } as unknown as MediaStorage;
  return { storage, objects };
}

/** A picture with every size, made up in memory. `salt` changes its checksum. */
export function prepared(owner: "products" | "weavers", code: string, file: string, tryOn: boolean, salt = ""): PreparedImage {
  const identifier = file.replace(/\.[a-z]+$/, "");
  const checksum = Buffer.from(`${file}${salt}`).toString("hex").padEnd(64, "0").slice(0, 64);
  const base = baseKey(owner, code, identifier, versionHashOf(checksum));
  const names = VARIATION_NAMES.filter((n) => tryOn || n !== "try-on") as VariationName[];
  const variations: VariationFile[] = names.map((name, i) => ({
    name,
    width: 160 * (i + 1),
    height: 200 * (i + 1),
    mimeType: VARIATION_FILES[name].mimeType,
    sizeBytes: 10 + i,
    checksum: `${name}${checksum}`.slice(0, 64),
    read: async () => Buffer.from(`${file}:${name}`),
  }));
  return {
    owner, ownerCode: code, identifier, versionHash: versionHashOf(checksum), baseKey: base, masterKey: masterKey(base, file),
    master: { fileName: file, width: 1920, height: 2400, mimeType: "image/jpeg", sizeBytes: 100, checksum, read: async () => Buffer.from(file) },
    variations, processingVersion: PROCESSING_VERSION, warnings: [],
  };
}

/** The checked pictures for a plan, as the importer would build them from the files. */
export function assetsFor(plan: Plan, salt = ""): AssetReport {
  const products = new Map<string, ProductAsset>();
  const byProduct = new Map<string, Map<string, ProductAsset>>();
  for (const p of plan.products) {
    const files = new Map<string, ProductAsset>();
    for (const image of p.images) {
      const asset: ProductAsset = { batch: "batch-1", file: image.file, role: image.position === 0 ? "FRONT" : "DETAIL", prepared: prepared("products", p.code, image.file, image.isTryOn, salt), sourceWidth: 1120, sourceHeight: 1400, enlarged: true };
      files.set(image.file, asset);
      products.set(`batch-1|${image.file}`, asset);
    }
    byProduct.set(p.code, files);
  }
  const portfolio = new Map<string, PortfolioAsset>();
  for (const w of plan.weavers) {
    for (const item of w.portfolio) portfolio.set(`${w.code}|${item.file}`, { file: item.file, prepared: prepared("weavers", w.code, item.file, false), sourceWidth: 400, sourceHeight: 500 });
  }
  return { plan, products, byProduct, portfolio, warnings: [], stats: { productImages: products.size, portfolioImages: portfolio.size, variations: 0, webpVariations: 0, tryOnVariations: 0, bytesDerivatives: 0, bytesMasters: 0 } };
}
