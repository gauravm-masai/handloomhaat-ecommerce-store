// Reads and checks single picture files on the owner's computer (hero pictures). Only the real
// content counts: size, format and pixel size are measured, not trusted from
// the file name.

import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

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
