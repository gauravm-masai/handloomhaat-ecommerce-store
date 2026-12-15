// The one image pipeline. Every picture that enters the catalogue becomes a
// PreparedImage, whichever way it arrived:
//   - a manager's upload: prepareFromMaster() makes every size with Sharp;
//   - the bulk import: the sizes were already made, so the importer builds
//     the same PreparedImage from the batch manifest (see catalog/import).
// storePrepared() then uploads what is missing and nothing else.
//
// Server only. It does not touch the database; the catalog module records the
// result (catalog/product-images.ts).

import sharp from "sharp";
import { PROCESSING_VERSION, type VariationName } from "./image-config";
import { baseKey as makeBaseKey, identifierOf, masterKey as makeMasterKey, sha256, versionHashOf, type ImageOwner } from "./image-keys";
import { variationKey } from "./image-keys";
import { processProductImage, type ProcessOptions } from "./image-processor";
import type { MediaStorage } from "./storage";

export const MIN_MASTER_SIDE = 200;
export const MAX_MASTER_BYTES = 10 * 1024 * 1024;

export type StoredFile = {
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
  /** SHA-256 of the file. */
  checksum: string;
  read(): Promise<Buffer>;
};

export type VariationFile = StoredFile & { name: VariationName };

export type PreparedImage = {
  owner: ImageOwner;
  ownerCode: string;
  identifier: string;
  versionHash: string;
  /** Folder in the public bucket. */
  baseKey: string;
  /** The original, in the private bucket. */
  masterKey: string;
  master: StoredFile & { fileName: string };
  variations: VariationFile[];
  processingVersion: string;
  /** Sizes that could not be made, for example because the original is too small. */
  warnings: string[];
};

export class ImageRejected extends Error {}

const FORMATS: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Checks the real content of an upload, not its name. */
export async function inspectMaster(bytes: Buffer, fileName: string) {
  if (bytes.length > MAX_MASTER_BYTES) {
    throw new ImageRejected(`${fileName} is ${(bytes.length / 1048576).toFixed(1)} MB; the limit is 10 MB`);
  }
  let meta;
  try {
    meta = await sharp(bytes, { limitInputPixels: 64_000_000 }).metadata();
  } catch {
    throw new ImageRejected(`${fileName} is not a readable image`);
  }
  const mimeType = meta.format ? FORMATS[meta.format] : undefined;
  if (!mimeType) throw new ImageRejected(`${fileName} must be a JPEG, PNG or WebP picture`);
  const extension = (fileName.split(".").pop() ?? "").toLowerCase().replace("jpg", "jpeg");
  if (extension !== meta.format) throw new ImageRejected(`${fileName} ends in .${extension} but the picture is ${meta.format}`);

  const turned = [5, 6, 7, 8].includes(meta.orientation ?? 1);
  const width = (turned ? meta.height : meta.width) ?? 0;
  const height = (turned ? meta.width : meta.height) ?? 0;
  if (Math.min(width, height) < MIN_MASTER_SIDE) {
    throw new ImageRejected(`${fileName} is ${width}×${height} pixels; each side must be at least ${MIN_MASTER_SIDE}`);
  }
  return { mimeType, width, height };
}

const inMemory = (bytes: Buffer): Pick<StoredFile, "read" | "sizeBytes" | "checksum"> => ({
  read: async () => bytes,
  sizeBytes: bytes.length,
  checksum: sha256(bytes),
});

/**
 * A manager's upload: validates the original, makes every size that fits
 * (never enlarging), and names the folder after the original's checksum so
 * the same picture is never stored twice.
 */
export async function prepareFromMaster(
  input: { owner: ImageOwner; ownerCode: string; fileName: string; bytes: Buffer } & ProcessOptions,
): Promise<PreparedImage> {
  const { mimeType, width, height } = await inspectMaster(input.bytes, input.fileName);
  const processed = await processProductImage(input.bytes, { tryOn: input.tryOn, fit: input.fit });
  if (processed.variants.length === 0) {
    throw new ImageRejected(`${input.fileName} is ${width}×${height} pixels, too small for any storefront size`);
  }

  const identifier = identifierOf(input.fileName);
  const master = { ...inMemory(input.bytes), fileName: input.fileName, mimeType, width, height };
  const versionHash = versionHashOf(master.checksum);
  const base = makeBaseKey(input.owner, input.ownerCode, identifier, versionHash);

  return {
    owner: input.owner,
    ownerCode: input.ownerCode,
    identifier,
    versionHash,
    baseKey: base,
    masterKey: makeMasterKey(base, input.fileName),
    master,
    variations: processed.variants.map((v) => ({
      name: v.name as VariationName,
      width: v.width,
      height: v.height,
      mimeType: v.contentType,
      ...inMemory(v.buffer),
    })),
    processingVersion: PROCESSING_VERSION,
    warnings: processed.warnings,
  };
}

export type StoreResult = { uploaded: number; reused: number; bytesUploaded: number };

/**
 * Uploads the original and the sizes that are not already in storage. A
 * folder is named after the original's checksum, so a file that is there with
 * the same size is the same file and is left alone.
 */
export async function storePrepared(storage: MediaStorage, image: PreparedImage): Promise<StoreResult> {
  const result: StoreResult = { uploaded: 0, reused: 0, bytesUploaded: 0 };

  const present = new Map((await storage.list("public", image.baseKey)).map((o) => [o.key, o.size]));
  for (const file of image.variations) {
    const key = variationKey(image.baseKey, file.name);
    if (present.get(key) === file.sizeBytes) {
      result.reused += 1;
      continue;
    }
    await storage.upload("public", key, await file.read(), file.mimeType);
    result.uploaded += 1;
    result.bytesUploaded += file.sizeBytes;
  }

  const masters = new Map((await storage.list("masters", image.baseKey)).map((o) => [o.key, o.size]));
  if (masters.get(image.masterKey) === image.master.sizeBytes) {
    result.reused += 1;
  } else {
    await storage.upload("masters", image.masterKey, await image.master.read(), image.master.mimeType);
    result.uploaded += 1;
    result.bytesUploaded += image.master.sizeBytes;
  }
  return result;
}
