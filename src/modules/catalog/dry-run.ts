// The read-only report shown before anything is changed. It reads the files,
// the database and storage, and writes nothing.

import type { PrismaClient } from "@/generated/prisma/client";
import { PUBLIC_BUCKET } from "@/modules/media/image-config";
import type { MediaStorage } from "@/modules/media/storage";
import { classify, listCatalogueObjects, otherFolders, totalBytes } from "./cleanup";
import { formatValidation, mb } from "./import/report";
import type { Validated } from "./import/validate";
import { assess } from "./reset/run";

export type StorageUsage = { bucket: string; objects: number; bytes: number };

export async function storageUsage(db: PrismaClient): Promise<StorageUsage[]> {
  const rows = await db.$queryRawUnsafe<{ bucket: string; n: number; bytes: bigint }[]>(
    `SELECT bucket_id AS bucket, count(*)::int AS n, coalesce(sum((metadata->>'size')::bigint), 0)::bigint AS bytes
     FROM storage.objects GROUP BY bucket_id ORDER BY bucket_id`,
  );
  return rows.map((r) => ({ bucket: r.bucket, objects: r.n, bytes: Number(r.bytes) }));
}

export async function isMigrated(db: PrismaClient): Promise<boolean> {
  const [row] = await db.$queryRawUnsafe<{ ok: boolean }[]>(`SELECT to_regclass('public.image_variation') IS NOT NULL AS ok`);
  return row?.ok ?? false;
}

const PRESERVED = [
  "customer", "staff_user", "role", "permission", "setting", "audit_log", "media_asset", "taxonomy_term",
  "hero_slide", "ui_string", "nav_item", "home_section", "content_page", "placement", "campaign", "offer",
  "newsletter_subscriber", "membership",
];

export async function buildDryRunReport(
  db: PrismaClient,
  storage: MediaStorage,
  v: Validated,
  options: { sizeLimitMb?: number },
): Promise<string[]> {
  const out: string[] = [];
  const h = (title: string) => out.push("", `## ${title}`, "");
  const assessment = await assess(db);
  const usage = await storageUsage(db);
  const migrated = await isMigrated(db);
  const plan = v.plan;
  const skus = plan.products.reduce((n, p) => n + p.variants.length, 0);

  out.push("# Catalogue rebuild: read-only dry-run report", "", "Nothing was changed by this report.");

  h("1. Current database and storage");
  out.push(`Schema already migrated for the new picture tables: ${migrated ? "yes" : "no (the migration has not been applied)"}`, "");
  out.push("| Table (to be emptied, in delete order) | Rows |", "|---|---:|");
  for (const c of assessment.counts) out.push(`| ${c.table} | ${c.rows} |`);
  out.push("", "| Storage bucket | Files | Size |", "|---|---:|---:|");
  for (const u of usage) out.push(`| ${u.bucket} | ${u.objects} | ${mb(u.bytes)} |`);

  h("2. Existing records proposed for deletion");
  out.push("Deleted in one transaction, children first, and only after a snapshot file is written:", "");
  out.push(assessment.plan.order.map((t) => `\`${t}\``).join(", "), "");
  const nulled = [...assessment.nulled, ...assessment.detached].filter((n) => n.rows > 0);
  if (nulled.length) {
    out.push("Rows that stay but lose their link to a deleted row (and are reconnected afterwards):", "");
    for (const n of nulled) out.push(`- \`${n.table}.${n.column}\`: ${n.rows} rows`);
  }
  const legacy = classify(await listCatalogueObjects(storage, "public"), new Set());
  out.push(
    "",
    `Storage objects in the public bucket under \`products/\` and \`weavers/\`: ${legacy.legacy.length + legacy.orphaned.length} files, ${mb(totalBytes([...legacy.legacy, ...legacy.orphaned]))}.`,
    "They are only removed by `catalog:cleanup`, after verification passes. Hero, brand and editorial files are never examined.",
    `Other folders in the public bucket (not touched): ${(await otherFolders(storage, "public")).join(", ") || "none"}`,
  );

  h("3. Preserved");
  const present: string[] = [];
  for (const table of PRESERVED) {
    const [row] = await db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM "${table}"`);
    present.push(`${table} (${row?.n ?? 0})`);
  }
  out.push(present.join(", "), "", "Also preserved: the migration history, the `heroes/` pictures and every other folder in storage.");

  h("4. Schema changes (migration 20261217000000_catalogue_rebuild)");
  out.push(
    "- `product_image`: one row per logical picture, with identifier, role (front/detail), version hash, public folder, private master key, source checksum, source and master size, whether it was enlarged, processing version and timestamps. The old single `object_key` is removed.",
    "- `image_variation` (new): one row per stored size (thumbnail, small, medium, large, xl, xxl, zoom, try-on) with object key, size, bytes, MIME type, checksum and processing version. Used by product pictures and weaver portfolio photos, exactly one parent (checked by the database).",
    "- `portfolio_item`: same picture columns instead of the old `image_key`.",
    "- Database checks: price above zero, stock not negative, picture sizes above zero, folder prefixes.",
    "- Index on `product(status, published_at)` for the homepage and listing order.",
    "- The migration refuses to run if `product_image` or `portfolio_item` still has rows, so the reset must come first.",
  );

  h("5. Source catalogue validation");
  out.push("```", ...formatValidation(v), "```");

  h("6. Expected final counts");
  out.push(
    "| What | Count |", "|---|---:|",
    `| Products | ${plan.products.length} |`,
    `| SKUs | ${skus} |`,
    `| Weavers | ${plan.weavers.length} |`,
    `| Weaver portfolio photos | ${v.assets.stats.portfolioImages} |`,
    `| Product pictures | ${v.assets.stats.productImages} |`,
    `| Product image sizes (WebP + try-on) | ${v.assets.stats.variations} (${v.assets.stats.webpVariations} + ${v.assets.stats.tryOnVariations}) |`,
  );

  h("7. Storage utilisation and capacity");
  const publicNow = usage.find((u) => u.bucket === PUBLIC_BUCKET)?.bytes ?? 0;
  const otherNow = usage.filter((u) => u.bucket !== PUBLIC_BUCKET).reduce((n, u) => n + u.bytes, 0);
  const adding = v.assets.stats.bytesDerivatives + v.assets.stats.bytesMasters;
  const nowTotal = publicNow + otherNow;
  const peak = nowTotal + adding;
  out.push(
    `- Used now: ${mb(nowTotal)} (old catalogue files: ${mb(totalBytes([...legacy.legacy, ...legacy.orphaned]))})`,
    `- To add: ${mb(v.assets.stats.bytesDerivatives)} public derivatives + ${mb(v.assets.stats.bytesMasters)} private originals = ${mb(adding)}`,
    `- Peak (before old files are cleaned up): ${mb(peak)}`,
    `- After cleanup: about ${mb(nowTotal - totalBytes([...legacy.legacy, ...legacy.orphaned]) + adding)}`,
  );
  if (options.sizeLimitMb) {
    out.push(`- Plan limit given: ${options.sizeLimitMb} MB. Peak ${peak / 1048576 > options.sizeLimitMb ? "EXCEEDS" : "is within"} it.`);
  } else {
    out.push("- The storage plan limit is not readable from the database. Check it in the Supabase dashboard (Free plan: 1 GB).");
  }

  h("8. Homepage and other dependency restoration");
  const slides = await db.$queryRawUnsafe<{ code: string; product: string | null; weaver: string | null }[]>(
    `SELECT h.code, p.code AS product, w.code AS weaver FROM hero_slide h
     LEFT JOIN product p ON p.id = h.product_id LEFT JOIN weaver w ON w.id = h.weaver_id ORDER BY h.code`,
  );
  const newProducts = new Set(plan.products.map((p) => p.code));
  const newWeavers = new Set(plan.weavers.map((w) => w.code));
  const unresolved = slides.filter((s) => (s.product && !newProducts.has(s.product)) || (s.weaver && !newWeavers.has(s.weaver)));
  out.push(
    `- Homepage banners that point at a product or weaver: ${slides.filter((s) => s.product || s.weaver).length} of ${slides.length}. The reset keeps the banners and their pictures; their links are saved by product and weaver code and reconnected after the import (\`--snapshot\`).`,
    `- Banners whose product or weaver code is missing from the new catalogue: ${unresolved.length}${unresolved.length ? ` (${unresolved.map((s) => s.code).join(", ")})` : ""}`,
    "- Taxonomy terms (weaves, states, colours…) are rebuilt from the new products by `npm run seed:content`, which keeps any wording Marketing already wrote.",
    "- Navigation columns, the homepage sections and the editorial pictures are untouched.",
  );

  h("10. Backup and rollback");
  out.push(
    "- `catalog:reset` writes `data/backups/catalogue-snapshot-<time>.json` first: every row it will delete, plus the banner and offer links by product and weaver code. The file is git-ignored.",
    "- The database part of a reset is one transaction: it all happens or none of it does.",
    "- Old storage files are not deleted until `catalog:cleanup` runs after `catalog:verify` passes, so the old catalogue's pictures stay available until then.",
    "- The old catalogue CSV files and the 27 old products are not in the repository. To go back to them you would restore a Supabase database backup (a paid-plan feature) or re-import from your own copy of the old CSVs. Please keep that copy.",
  );
  h("11. Outstanding issues and decisions");
  out.push(
    `2. **Enlarged pictures.** All ${v.assets.stats.productImages} product pictures were enlarged to 1920×2400 from about 1120×1400 sources. The zoom view will look soft. The real source size is stored on every picture so native photos can replace them later through the manager upload.`,
    "3. **Small portfolio photos.** 27 of the 30 weaver portfolio photos are 400×500, so they only have thumbnail and small sizes (never enlarged). Large weaver layouts will show them soft.",
    "4. **Banners.** The 20 homepage banners keep their artwork and are relinked by product and weaver code. If the new product with the same code looks different from the banner artwork, the banner still points at it. Please check the homepage by eye.",
    "5. **`APP_ENV=development` is required in .env** before `catalog:reset` will run, and the reset also needs the project reference typed as confirmation. `.env.example` now lists `APP_ENV` and the optional `PRODUCTION_PROJECT_REF`.",
    "6. **Dummy order data** (1 order, 1 cart line, 1 invoice, 1 order event) is deleted. The shopper account stays.",
    "7. **Storage plan limit** cannot be read from here. Peak use is shown in section 7.",
    "8. **The migration is not tested against a database** because I may not apply it to the development database. It was generated from the schema difference and reviewed by hand. Integration tests that need the new tables run after your approval.",
  );

  h("12. Exact commands after your approval");
  out.push(
    "Add `APP_ENV=development` to your .env first. Then, one at a time:",
    "",
    "```",
    "npm run catalog:audit -- --expect-products 100 --expect-skus 199 --expect-weavers 25 --expect-portfolio 30 --expect-images 200 --expect-variations 1433 --expect-tryon 33",
    "npm run catalog:reset -- --confirm <project reference from SUPABASE_URL>",
    "npm run db:migrate",
    "npm run catalog:import -- --snapshot data/backups/<the file the reset printed>",
    "npm run seed:content",
    "npm run catalog:verify",
    "npm run catalog:cleanup -- --confirm delete-old-catalogue-files",
    "```",
    "",
  );
  return out;
}
