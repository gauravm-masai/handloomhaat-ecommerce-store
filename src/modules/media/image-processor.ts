import sharp from "sharp";
import {
  IMAGE_VARIANTS,
  TRY_ON_CONFIG,
} from "./image-config";

export type ProcessOptions = {
  /** Also make the try-on file. */
  tryOn?: boolean;
  /** "contain" keeps the whole garment in view (products). "cover" fills the frame (textile close-ups). */
  fit?: "contain" | "cover";
};

export async function processProductImage(
  input: Buffer,
  { tryOn = false, fit = "contain" }: ProcessOptions = {}
) {
  const source = sharp(input, {
    limitInputPixels: 64_000_000,
  });

  const metadata = await source.metadata();

  if (!metadata.width || !metadata.height) {
    throw new Error("Invalid image dimensions");
  }

  if (
    !metadata.format ||
    !["jpeg", "png", "webp"].includes(metadata.format)
  ) {
    throw new Error("Unsupported image format");
  }

  const rotated = [5, 6, 7, 8].includes(
    metadata.orientation ?? 1
  );

  const width = rotated
    ? metadata.height
    : metadata.width;

  const height = rotated
    ? metadata.width
    : metadata.height;

  const variants = [];
  const warnings: string[] = [];

  for (const [name, config] of Object.entries(
    IMAGE_VARIANTS
  )) {
    if (
      width < config.width ||
      height < config.height
    ) {
      warnings.push(
        `${name} skipped due to insufficient resolution`
      );

      continue;
    }

    const buffer = await source
      .clone()
      .rotate()
      .toColourspace("srgb")
      .resize({
        width: config.width,
        height: config.height,
        fit,
        background: "#FAF7F0",
        withoutEnlargement: true,
      })
      .webp({
        quality: config.quality,
        effort: 5,
      })
      .toBuffer();

    variants.push({
      name,
      buffer,
      width: config.width,
      height: config.height,
      contentType: "image/webp",
      sizeBytes: buffer.length,
    });
  }

  if (tryOn) {
    const config = TRY_ON_CONFIG;

    if (
      width >= config.width &&
      height >= config.height
    ) {
      const buffer = await source
        .clone()
        .rotate()
        .toColourspace("srgb")
        .resize({
          width: config.width,
          height: config.height,
          fit: "contain",
          background: "#FFFFFF",
          withoutEnlargement: true,
        })
        .jpeg({
          quality: config.quality,
        })
        .toBuffer();

      variants.push({
        name: "try-on",
        buffer,
        width: config.width,
        height: config.height,
        contentType: "image/jpeg",
        sizeBytes: buffer.length,
      });
    } else {
      warnings.push("Try-on source resolution too low");
    }
  }

  return {
    originalWidth: width,
    originalHeight: height,
    variants,
    warnings,
  };
}