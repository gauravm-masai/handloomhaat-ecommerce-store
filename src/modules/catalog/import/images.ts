// Reads and checks the picture files on the owner's computer. Only the real
// content counts: size, format and pixel size are measured, not trusted from
// the file name.

import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { Plan, Rejection } from "./plan";

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const MIN_SIDE = 200;
const MAX_SIDE = 8000;

const TYPES: Record<string, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export type ImageCheck = { ok: true; contentType: string } | { ok: false; reason: string };

export interface ImageSource {
  inspect(file: string): Promise<ImageCheck>;
  read(file: string): Promise<{ bytes: Buffer; contentType: string }>;
}

export function createFolderImages(folder: string): ImageSource {
  // File names are already limited to letters, digits, dot, dash and underscore.
  const pathOf = (file: string) => path.join(folder, file);

  return {
    async read(file) {
      const extension = path.extname(file).slice(1).toLowerCase();
      const contentType =
        extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : "image/jpeg";
      return { bytes: await readFile(pathOf(file)), contentType };
    },

    async inspect(file) {
      let bytes: Buffer;
      try {
        bytes = await readFile(pathOf(file));
      } catch {
        return { ok: false, reason: "not found in the images folder" };
      }
      if (bytes.length > MAX_IMAGE_BYTES) {
        return {
          ok: false,
          reason: `is ${(bytes.length / 1024 / 1024).toFixed(1)} MB, the limit is 3 MB`,
        };
      }

      let format: string | undefined;
      let width: number | undefined;
      let height: number | undefined;
      try {
        ({ format, width, height } = await sharp(bytes).metadata());
      } catch {
        return { ok: false, reason: "is not a readable image" };
      }

      const contentType = format ? TYPES[format] : undefined;
      if (!contentType) return { ok: false, reason: "must be a JPEG, PNG or WebP picture" };

      const extension = path.extname(file).slice(1).toLowerCase().replace("jpg", "jpeg");
      if (extension !== format) {
        return { ok: false, reason: `ends in .${extension} but the picture is ${format}` };
      }
      if (!width || !height || Math.min(width, height) < MIN_SIDE || Math.max(width, height) > MAX_SIDE) {
        return {
          ok: false,
          reason: `is ${width ?? "?"}×${height ?? "?"} pixels, each side must be ${MIN_SIDE} to ${MAX_SIDE}`,
        };
      }
      return { ok: true, contentType };
    },
  };
}

/**
 * Drops every weaver and product that has a missing or unusable picture, and
 * every product whose weaver was dropped. Each problem is reported.
 */
export async function checkImages(plan: Plan, images: ImageSource): Promise<Plan> {
  const results = new Map<string, ImageCheck>();
  const inspect = async (file: string) => {
    const known = results.get(file);
    if (known) return known;
    const result = await images.inspect(file);
    results.set(file, result);
    return result;
  };

  const rejections: Rejection[] = [...plan.rejections];
  const rejectedWeavers = [...plan.rejectedWeavers];
  const rejectedProducts = [...plan.rejectedProducts];

  const weavers = [];
  for (const weaver of plan.weavers) {
    const problems: string[] = [];
    for (const { file } of weaver.portfolio) {
      const result = await inspect(file);
      if (!result.ok) problems.push(`portfolio_image_files: ${file} ${result.reason}`);
    }
    if (problems.length) {
      rejections.push({ file: "weavers.csv", row: weaver.row, key: weaver.code, reason: problems.join("; ") });
      rejectedWeavers.push(weaver.code);
    } else {
      weavers.push(weaver);
    }
  }

  const products = [];
  const kept = new Set(weavers.map((weaver) => weaver.code));
  for (const product of plan.products) {
    const problems: string[] = [];
    if (!kept.has(product.weaverCode)) {
      problems.push(`weaver_code: ${product.weaverCode} was not accepted, see the weaver report`);
    }
    for (const { file } of product.images) {
      const result = await inspect(file);
      if (!result.ok) problems.push(`image_files: ${file} ${result.reason}`);
    }
    if (problems.length) {
      rejections.push({
        file: "products.csv",
        row: product.rows[0] ?? null,
        key: product.code,
        reason: problems.join("; "),
      });
      rejectedProducts.push(product.code);
    } else {
      products.push(product);
    }
  }

  return { weavers, products, rejections, rejectedWeavers, rejectedProducts };
}
