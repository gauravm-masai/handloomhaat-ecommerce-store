// Where a picture lives in storage. One layout for every picture, so the
// importer, manager uploads and the storefront all agree.
//
//   products/{product_code}/{image_identifier}/{version_hash}/{size}.webp
//   weavers/{weaver_code}/{image_identifier}/{version_hash}/{size}.webp
//
// The public bucket holds those folders. The private bucket holds the
// original upload under the same folder as master.<ext>.

import { createHash } from "node:crypto";
import { PROCESSING_VERSION, VARIATION_FILES, type VariationName } from "./image-config";

export type ImageOwner = "products" | "weavers";

const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function segment(name: string, value: string): string {
  if (!SEGMENT.test(value)) throw new Error(`${name} "${value}" is not safe to use in a storage path`);
  return value;
}

/** The folder of one picture in the public bucket. */
export function baseKey(owner: ImageOwner, ownerCode: string, identifier: string, versionHash: string): string {
  return [owner, segment("code", ownerCode), segment("identifier", identifier), segment("version", versionHash)].join("/");
}

/** The object key of one stored size. */
export function variationKey(base: string, name: VariationName): string {
  return `${base}/${VARIATION_FILES[name].file}`;
}

/** The original upload, in the private bucket. */
export function masterKey(base: string, fileName: string): string {
  const extension = fileName.includes(".") ? fileName.slice(fileName.lastIndexOf(".")).toLowerCase() : "";
  return `${base}/master${extension}`;
}

/** The picture's name without its extension: HH-SAR-001-front-1920.jpg gives HH-SAR-001-front-1920. */
export function identifierOf(fileName: string): string {
  const base = fileName.split("/").pop() ?? fileName;
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(0, dot) : base;
}

export const sha256 = (bytes: Buffer | Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

/**
 * A new original gets a new folder. The hash covers the original's bytes and
 * the processing version, so the same upload under the same settings reuses
 * the same folder and nothing is stored twice.
 */
export function versionHashOf(sourceChecksum: string, processingVersion = PROCESSING_VERSION): string {
  return createHash("sha256").update(`${sourceChecksum}:${processingVersion}`).digest("hex").slice(0, 24);
}
