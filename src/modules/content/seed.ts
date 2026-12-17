// Puts the approved starting content in the database. Safe to run again: it only
// ever adds what is missing, so edits made by Marketing are never overwritten.

import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { slugify } from "@/modules/catalog/import/slug";
import { publicProducts } from "@/modules/catalog/visibility";
import { markerPercent } from "./map";

const nav: z.ZodType<NavNode> = z.lazy(() =>
  z.object({
    label: z.string().min(1),
    href: z.string().optional(),
    source: z.enum(["WEAVE", "FABRIC", "OCCASION", "STATE", "REGION", "COLOUR", "COLLECTION", "CATEGORY"]).optional(),
    /** Object key of a picture already in media_asset, shown beside the menu's columns. */
    image: z.string().optional(),
    children: z.array(nav).optional(),
  }),
);
type NavNode = {
  label: string;
  href?: string;
  image?: string;
  source?: "WEAVE" | "FABRIC" | "OCCASION" | "STATE" | "REGION" | "COLOUR" | "COLLECTION" | "CATEGORY";
  children?: NavNode[];
};

export const seedFiles = {
  strings: z.array(z.object({ key: z.string().min(1), text: z.string(), href: z.string().optional() })),
  /** Business rules and listing options. A value changed by a manager is kept. */
  settings: z.array(z.object({ key: z.string().min(1), value: z.unknown() })),
  nav: z.object({ header: z.array(nav), footer: z.array(nav) }),
  terms: z.array(
    z.object({
      kind: z.enum(["WEAVE", "FABRIC", "COLOUR", "STATE", "REGION", "OCCASION"]),
      name: z.string(),
      description: z.string().nullable(),
    }),
  ),
  map: z.object({ markers: z.record(z.string(), z.tuple([z.number(), z.number()])) }),
  home: z.object({
    sections: z.array(z.string()),
    placements: z.record(z.string(), z.array(z.tuple([z.string(), z.string()]))),
    heroTemplates: z.object({ discoverPrimaryLabel: z.string() }),
    heroFallback: z.object({
      code: z.string(),
      imageFile: z.string(),
      /** The product in the picture, so the slide offers "Shop this look". */
      productCode: z.string().optional(),
      story: z.enum(["INSPIRE", "DISCOVER", "CONNECT"]),
      label: z.string(),
      headline: z.string(),
      body: z.string(),
      primaryLabel: z.string(),
      primaryKind: z.enum(["PATH"]),
      primaryRef: z.string(),
      secondaryLabel: z.string(),
      secondaryKind: z.enum(["PATH"]),
      secondaryRef: z.string(),
    }),
  }),
};

export type SeedInput = { [K in keyof typeof seedFiles]: z.infer<(typeof seedFiles)[K]> };

export async function seedContent(db: PrismaClient, input: SeedInput) {
  const added: Record<string, number> = {};
  const warnings: string[] = [];

  added.strings = (
    await db.uiString.createMany({
      data: input.strings.map((s) => ({ key: s.key, text: s.text, href: s.href ?? null })),
      skipDuplicates: true,
    })
  ).count;

  added.settings = (
    await db.setting.createMany({
      data: input.settings.map((s) => ({ key: s.key, value: s.value as Prisma.InputJsonValue })),
      skipDuplicates: true,
    })
  ).count;

  // The menus are seeded only into an empty table: a menu is edited as a whole.
  added.nav = 0;
  if ((await db.navItem.count()) === 0) {
    const add = async (menu: "HEADER" | "FOOTER", nodes: NavNode[], parentId: string | null) => {
      for (const [position, node] of nodes.entries()) {
        const row = await db.navItem.create({
          data: { menu, parentId, label: node.label, href: node.href ?? null, source: node.source ?? null, position },
        });
        added.nav += 1;
        if (node.children) await add(menu, node.children, row.id);
      }
    };
    await add("HEADER", input.nav.header, null);
    await add("FOOTER", input.nav.footer, null);
  }

  added.sections = (
    await db.homeSection.createMany({
      data: input.home.sections.map((key, i) => ({ key, position: (i + 1) * 10 })),
      skipDuplicates: true,
    })
  ).count;

  // One term for every value the catalogue uses. Wording written by Marketing is kept.
  const products = await db.product.findMany({
    where: publicProducts,
    select: { weave: true, fabric: true, state: true, region: true, occasion: true, variants: { select: { colour: true } } },
  });
  const names: Record<"WEAVE" | "FABRIC" | "STATE" | "REGION" | "OCCASION" | "COLOUR", Set<string>> = {
    WEAVE: new Set(), FABRIC: new Set(), STATE: new Set(), REGION: new Set(), OCCASION: new Set(), COLOUR: new Set(),
  };
  for (const p of products) {
    if (p.weave) names.WEAVE.add(p.weave);
    if (p.fabric) names.FABRIC.add(p.fabric);
    if (p.state) names.STATE.add(p.state);
    if (p.region) names.REGION.add(p.region);
    if (p.occasion) names.OCCASION.add(p.occasion);
    for (const v of p.variants) if (v.colour) names.COLOUR.add(v.colour);
  }
  const written = new Map(input.terms.map((t, i) => [`${t.kind}:${t.name}`, { ...t, position: i }]));
  const terms = (Object.keys(names) as (keyof typeof names)[]).flatMap((kind) =>
    [...names[kind]].sort().map((name) => {
      const known = written.get(`${kind}:${name}`);
      return {
        kind,
        name,
        slug: slugify(name),
        description: known?.description ?? null,
        position: known?.position ?? 1000,
      };
    }),
  );
  added.terms = (await db.taxonomyTerm.createMany({ data: terms, skipDuplicates: true })).count;
  for (const t of input.terms) {
    if (!names[t.kind].has(t.name)) warnings.push(`terms.json: no product has ${t.kind} "${t.name}"`);
  }

  // Pictures beside menus and state markers on the map: filled in only where still empty.
  added.menuPictures = 0;
  for (const top of input.nav.header) {
    if (!top.image) continue;
    const media = await db.mediaAsset.findUnique({ where: { objectKey: top.image } });
    if (!media) {
      warnings.push(`nav.json: picture ${top.image} is not loaded, run import:heroes first`);
      continue;
    }
    added.menuPictures += (
      await db.navItem.updateMany({ where: { menu: "HEADER", parentId: null, label: top.label, mediaId: null }, data: { mediaId: media.id } })
    ).count;
  }
  added.mapMarkers = 0;
  for (const [state, [lon, lat]] of Object.entries(input.map.markers)) {
    const { x, y } = markerPercent(lon, lat);
    added.mapMarkers += (
      await db.taxonomyTerm.updateMany({ where: { kind: "STATE", name: state, mapX: null }, data: { mapX: x, mapY: y } })
    ).count;
  }

  // Curated placements, only for a slot that has none yet.
  added.placements = 0;
  for (const [slot, entries] of Object.entries(input.home.placements)) {
    if ((await db.placement.count({ where: { slot } })) > 0) continue;
    for (const [position, [targetType, targetRef]] of entries.entries()) {
      await db.placement.create({ data: { slot, position, targetType, targetRef } });
      added.placements += 1;
    }
  }

  // The approved fallback hero is one published record.
  added.fallbackHero = 0;
  if ((await db.heroSlide.count({ where: { fallback: true } })) === 0) {
    const f = input.home.heroFallback;
    const media = await db.mediaAsset.findUnique({ where: { objectKey: `heroes/${f.imageFile}` } });
    if (!media) {
      warnings.push(`fallback hero: run import:heroes first, picture ${f.imageFile} is not loaded yet`);
    } else {
      const product = f.productCode ? await db.product.findUnique({ where: { code: f.productCode }, select: { id: true } }) : null;
      await db.heroSlide.create({
        data: {
          code: f.code, productId: product?.id ?? null, story: f.story, mediaId: media.id, fallback: true,
          label: f.label, headline: f.headline, body: f.body,
          primaryLabel: f.primaryLabel, primaryKind: f.primaryKind, primaryRef: f.primaryRef,
          secondaryLabel: f.secondaryLabel, secondaryKind: f.secondaryKind, secondaryRef: f.secondaryRef,
        },
      });
      added.fallbackHero = 1;
    }
  }
  return { added, warnings };
}
