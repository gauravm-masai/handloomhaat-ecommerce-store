// Prepares the website logo files from the approved artwork in brand/.
// The artwork is never redrawn. Horizontal: copied as is. Stacked: trimmed
// to its content and recoloured to Warm Ivory (#FCF8EF) for the Peacock footer.
// Run: npx tsx scripts/build-brand-assets.ts
import { copyFile } from "node:fs/promises";
import sharp from "sharp";

const IVORY = { r: 0xfc, g: 0xf8, b: 0xef };

await copyFile(
  "brand/Ornamental HandloomHaat Teal Logo.png",
  "public/brand/handloomhaat-horizontal.png",
);

const { data, info } = await sharp("brand/HandloomHaat ornamental peacock logo.png")
  .raw()
  .toBuffer({ resolveWithObject: true });
for (let i = 0; i < data.length; i += 4) {
  data[i] = IVORY.r;
  data[i + 1] = IVORY.g;
  data[i + 2] = IVORY.b;
}
await sharp(data, { raw: info })
  .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 10 })
  .png({ compressionLevel: 9 })
  .toFile("public/brand/handloomhaat-stacked-ivory.png");
console.log("Brand assets written to public/brand/");
