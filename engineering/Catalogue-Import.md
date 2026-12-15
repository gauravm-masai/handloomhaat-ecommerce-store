# Catalogue import, reset and images

How products, weavers and pictures get into the database and storage, and how
to reset the development catalogue. Plain words first, commands after.

## What goes where

| Thing | Where | Notes |
|---|---|---|
| Product, SKU, weaver rows | PostgreSQL | `product`, `variant`, `weaver`, `category`, `collection` |
| One logical picture | `product_image`, `portfolio_item` | alt text, order, role (front/detail), try-on flag, source size, checksums |
| Each stored size of a picture | `image_variation` | thumbnail, small, medium, large, xl, xxl, zoom (WebP) and try-on (JPEG) |
| Public derivatives | Supabase bucket `handloomhaat-catalog` | the only files the browser downloads |
| Original uploads | Supabase bucket `handloomhaat-masters` (private) | never served to the browser |

"Variation" always means a picture size. A product's size or colour is a
`variant` (a SKU). The two are never mixed.

## Storage layout

```
products/{product_code}/{image_identifier}/{version_hash}/thumbnail.webp
                                                         /small.webp  medium.webp  large.webp
                                                         /xl.webp  xxl.webp  zoom.webp  try-on.jpg
weavers/{weaver_code}/{image_identifier}/{version_hash}/...same file names...
```

The private bucket uses the same folder with `master.<ext>`. The version hash
comes from the original's checksum, so the same original is never stored twice
and a replaced original gets a new folder (so browsers never show a stale file).

## Where each size is used

Autocomplete, mini cart, cart, checkout and order history: thumbnail. Wishlist:
small. Listing and homepage cards: large. Recently viewed: medium. Product
gallery: xl, with xxl for full screen and zoom for magnification. Try-on: the
designated try-on file. `src/modules/media/image-delivery.ts` holds the table;
`src/components/ui/CatalogImage.tsx` renders a `srcset` so the browser picks the
smallest sharp file. Catalogue pictures are not re-compressed by Next.js.

## Source files

`data/catalog/batch-<n>/` (git-ignored). Each batch has `products.csv`,
`image-audit.csv`, `all-views/manifest.csv` and `images/`. Exactly one batch has
`weavers.csv` (the master weaver list and portfolio photos). Other batches may
carry `weaver-references.csv`, which is checked against the master list.
Batches are found by name, so adding `batch-4` needs no code change.

## Commands

| Command | What it does |
|---|---|
| `npm run catalog:audit` | Checks every file, checksum and size. Touches nothing else. Optional `--expect-products 100 --expect-skus 199 ...` confirms totals. |
| `npm run catalog:dry-run` | The audit plus a read-only look at the database and storage; writes `data/reports/catalogue-rebuild-dry-run.md`. |
| `npm run catalog:reset -- --confirm <project ref>` | Development only. Saves a snapshot, then empties the catalogue and what depends on it. |
| `npm run catalog:import` | Adds or updates products. Never resets. Safe to repeat. `--dry-run`, `--only <code>`, `--snapshot <file>`. |
| `npm run catalog:verify` | Compares database and storage with the files. |
| `npm run catalog:cleanup` | Lists old catalogue files in storage; `--confirm delete-old-catalogue-files` removes them, only after verify passes. |

`npm run import:catalog` still works and runs `catalog:import`.

## Reset safety

The reset refuses unless all of these hold: `APP_ENV=development` in `.env`,
not on the hosting platform, the database, direct connection and storage address
are the same Supabase project, it is not `PRODUCTION_PROJECT_REF`, and you typed
the project reference. It finds what to empty from the database's own foreign
keys and stops if it would touch accounts, roles, settings or content. Homepage
banner links are saved by product and weaver code and restored by
`catalog:import --snapshot <file>`. Run the reset before `npm run db:migrate`:
the new migration refuses to run while the old picture rows exist.

## Adding pictures later

A manager upload goes through `prepareFromMaster` and `storePrepared`
(`src/modules/media/image-service.ts`): the original is checked by its real
content, every size that fits is made (never enlarged, rotated upright, sRGB),
files already stored are reused, and metadata is returned for the catalogue
module to save. Nobody uploads sizes by hand.

## Stock

There is no stock: ready items never run out (CLAUDE.md). The brief's stock demo was dropped by decision.
