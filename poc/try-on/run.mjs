// Virtual try-on proof of concept using the Gemini API. Not part of the store.
//
//   node --env-file-if-exists=.env poc/try-on/run.mjs --dry-run
//   node --env-file-if-exists=.env poc/try-on/run.mjs
//   node --env-file-if-exists=.env poc/try-on/run.mjs --model gemini-3-pro-image
//
// Inputs:  poc/try-on/input/person.jpg
//          poc/try-on/input/garments/saree-*.jpg or kurta-*.jpg
// Outputs: poc/try-on/output/<model>/

import { appendFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };
const root = import.meta.dirname;
const inputDir = path.join(root, "input");
const garmentDir = path.join(inputDir, "garments");

const { values } = parseArgs({
  options: {
    model: { type: "string", default: "gemini-nano-banana-3" },
    "dry-run": { type: "boolean", default: false },
  },
});

const DRAPE = {
  saree:
    "Drape it as a saree in the Nivi style: pleats at the front, the pallu over the left shoulder, " +
    "with a matching blouse.",
  kurta: "Fit it as a kurta with natural folds at the shoulders, sleeves and hem.",
};

function promptFor(fileName) {
  const type = fileName.toLowerCase().startsWith("kurta") ? "kurta" : "saree";
  return [
    `The first image is a shopper. The second image is a ${type} sold in an online store.`,
    `Create a photorealistic image of the same shopper wearing that ${type}. ${DRAPE[type]}`,
    "Take only the garment from the second image. Ignore the model wearing it, their jewellery and the background.",
    "Replace all of the shopper's current clothing, including any jacket.",
    "Keep the shopper's face, skin tone, hair, body shape, pose and background unchanged.",
    "Reproduce the fabric colour, border, motifs and texture exactly. Do not invent new patterns.",
  ].join(" ");
}

async function imagePart(file) {
  const mime = MIME[path.extname(file).toLowerCase()];
  return { type: "image", mime_type: mime, data: (await readFile(file)).toString("base64") };
}

async function images(dir) {
  const names = await readdir(dir).catch(() => []);
  return names.filter((n) => MIME[path.extname(n).toLowerCase()]).sort();
}

const person = (await images(inputDir)).find((n) => path.parse(n).name.toLowerCase() === "person");
const garments = await images(garmentDir);

if (!person || garments.length === 0) {
  console.error(`Add ${path.join(inputDir, "person.jpg")} and at least one image in ${garmentDir}.`);
  process.exit(1);
}

console.log(`Model: ${values.model}. Images to generate: ${garments.length} (each one is billed).`);

if (values["dry-run"]) {
  for (const g of garments) console.log(`\n${g}\n  ${promptFor(g)}`);
  process.exit(0);
}

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("GEMINI_API_KEY is not set. Put it in .env at the project root.");
  process.exit(1);
}

const outDir = path.join(root, "output", values.model);
await mkdir(outDir, { recursive: true });
const personPart = await imagePart(path.join(inputDir, person));
let failed = 0;

for (const garment of garments) {
  const started = Date.now();
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
        "Api-Revision": "2026-05-20",
      },
      body: JSON.stringify({
        model: values.model,
        store: false, // The Interactions API otherwise keeps each request, photo included.
        input: [
          { type: "text", text: promptFor(garment) },
          personPart,
          await imagePart(path.join(garmentDir, garment)),
        ],
      }),
      signal: AbortSignal.timeout(180_000),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${body.error?.message ?? "unknown error"}`);

    const image = body.steps
      ?.filter((step) => step.type === "model_output")
      .flatMap((step) => step.content ?? [])
      .find((part) => part.type === "image");
    if (!image) throw new Error("No image returned. It may have been blocked by a safety filter.");

    const extension = image.mime_type === "image/png" ? "png" : "jpg";
    const file = path.join(outDir, `${path.parse(garment).name}-${Date.now()}.${extension}`);
    await writeFile(file, Buffer.from(image.data, "base64"));

    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`OK   ${garment} -> ${file} (${seconds}s)`);
    await appendFile(path.join(root, "output", "runs.csv"), `${values.model},${garment},ok,${seconds}\n`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${garment}: ${error.message}`);
    await appendFile(path.join(root, "output", "runs.csv"), `${values.model},${garment},fail,\n`);
  }
}

process.exit(failed ? 1 : 0);
