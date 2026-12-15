// Puts the starting stories and looks in the database. Safe to run again: it only
// adds what is missing (by address), so edits made by Marketing are never overwritten.
// A product is found by its code; one that is missing is reported and left out.

import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";

const story = z.object({
  slug: z.string().min(1),
  kind: z.enum(["MAKER", "TECHNIQUE", "OCCASION"]),
  title: z.string().min(1),
  standfirst: z.string().min(1),
  heading: z.string().min(1),
  bodyOne: z.string().min(1),
  bodyTwo: z.string().min(1),
  product: z.string().min(1),
  featured: z.boolean().optional(),
});
const look = z.object({
  slug: z.string().min(1),
  occasion: z.string().min(1),
  title: z.string().min(1),
  styling: z.string().min(1),
  story: z.string().optional(),
  pieces: z.array(z.string().min(1)).min(1),
});

export const editorialFile = z.object({ stories: z.array(story), looks: z.array(look) });
export type EditorialInput = z.infer<typeof editorialFile>;

export async function seedEditorial(db: PrismaClient, input: EditorialInput) {
  const added = { stories: 0, looks: 0, nav: 0 };
  const warnings: string[] = [];

  const products = await db.product.findMany({ where: { code: { in: [...new Set([...input.stories.map((s) => s.product), ...input.looks.flatMap((l) => l.pieces)])] } }, select: { id: true, code: true } });
  const idOf = new Map(products.map((p) => [p.code, p.id]));
  const need = (code: string, where: string) => {
    const id = idOf.get(code);
    if (!id) warnings.push(`${where}: no product has code ${code}`);
    return id;
  };

  for (const [position, s] of input.stories.entries()) {
    if (await db.story.findUnique({ where: { slug: s.slug }, select: { id: true } })) continue;
    await db.story.create({
      data: {
        slug: s.slug, kind: s.kind, title: s.title, standfirst: s.standfirst, heading: s.heading, bodyOne: s.bodyOne, bodyTwo: s.bodyTwo,
        productId: need(s.product, `story ${s.slug}`) ?? null,
        featured: s.featured ?? false,
        position: (position + 1) * 10,
        status: "PUBLISHED",
      },
    });
    added.stories += 1;
  }

  for (const [position, l] of input.looks.entries()) {
    if (await db.look.findUnique({ where: { slug: l.slug }, select: { id: true } })) continue;
    const storyId = l.story ? (await db.story.findUnique({ where: { slug: l.story }, select: { id: true } }))?.id : undefined;
    const pieces = l.pieces.flatMap((code, i) => {
      const productId = need(code, `look ${l.slug}`);
      return productId ? [{ productId, position: (i + 1) * 10, optional: true }] : [];
    });
    await db.look.create({
      data: { slug: l.slug, occasion: l.occasion, title: l.title, styling: l.styling, storyId: storyId ?? null, position: (position + 1) * 10, status: "PUBLISHED", pieces: { create: pieces } },
    });
    added.looks += 1;
  }

  // Stories and the lookbook join the menus beside the weavers. Added once, by address.
  const additions = [
    { menu: "HEADER" as const, group: "Our Weavers", items: [{ label: "Stories", href: "/stories" }, { label: "Lookbook", href: "/lookbook" }] },
    { menu: "FOOTER" as const, group: "Discover", items: [{ label: "Stories", href: "/stories" }, { label: "Lookbook", href: "/lookbook" }] },
  ];
  for (const { menu, group, items } of additions) {
    const parent = await db.navItem.findFirst({ where: { menu, parentId: null, label: group }, select: { id: true } });
    if (!parent) {
      warnings.push(`${menu.toLowerCase()} menu has no "${group}" group; add Stories and Lookbook by hand`);
      continue;
    }
    const children = await db.navItem.findMany({ where: { parentId: parent.id }, select: { href: true, position: true } });
    let position = Math.max(-1, ...children.map((c) => c.position));
    for (const item of items) {
      if (children.some((c) => c.href === item.href)) continue;
      position += 1;
      await db.navItem.create({ data: { menu, parentId: parent.id, label: item.label, href: item.href, position } });
      added.nav += 1;
    }
  }

  return { added, warnings };
}
