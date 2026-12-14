# Virtual try-on proof of concept (Google Gemini API)

Question: can it drape our sarees well enough to show a shopper?

## Set up

1. In Google AI Studio, create an API key on a project with billing turned on. Image output has no free tier, and on the paid tier Google does not use uploads to improve its products.
2. Copy `.env.example` to `.env` at the project root and set `GEMINI_API_KEY`.
3. Add images. These folders are ignored by Git, so your photo is never committed.
   - `poc/try-on/input/person.jpg`: front-facing, full length, plain background. Use a photo of yourself.
   - `poc/try-on/input/garments/`: `saree-silk.jpg`, `saree-cotton.jpg`, `saree-border.jpg`, and optionally `kurta-1.jpg`.

## Run (from the project root)

    node --env-file-if-exists=.env poc/try-on/run.mjs --dry-run
    node --env-file-if-exists=.env poc/try-on/run.mjs
    node --env-file-if-exists=.env poc/try-on/run.mjs --model gemini-3-pro-image

The dry run sends nothing. Each real run is billed per image.

## Score (1 to 5)

| Model | Garment | Drape | Colour | Border and motifs | Face unchanged | Seconds | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| gemini-nano-banana-3 | Blue and magenta | 5 | 4 | 3 | 4 | 20 | Large paisleys on the body are missing. Necklace changed. |
| gemini-nano-banana-3 | Rust, heavy border | 5 | 5 | 4 | 4 | 13 | Scalloped border kept. Necklace changed. |
| gemini-nano-banana-3 | Green and gold | 5 | 5 | 4 | 4 | 13 | Closest to the product picture. |

Scores are Claude's first pass from 14 Dec 2026, awaiting my review.

Proposed pass mark: every score 4 or higher on at least 2 of 3 sarees, in under 60 seconds. On these scores it passes.

Not yet tested: other people, body types and poses, indoor or poor-quality photos, kurtas, and repeat runs of the same input.

## Decision

Awaiting my review.
