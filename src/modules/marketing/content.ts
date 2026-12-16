import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { slugify } from "@/modules/catalog/import/slug";
import { publicProducts } from "@/modules/catalog/visibility";
import { collectionHref } from "@/modules/content/links";
import { mediaUrl } from "@/modules/content/media";
import { contentInput, kindLabel, PAGES, type ContentInput, type ContentKind } from "./content-rules";
import { isRunning } from "./visibility";

// Drafts live in content_page; what shoppers read stays in the tables the store
// already uses (hero_slide, story, look, placement). Publishing copies one to the
// other, so saving a draft never changes the public page.

const GRANT = "marketing.content.manage";
export const FEATURED_SLOT = "home.collections";

const TYPE = { banner: "BANNER", collection: "FEATURED_COLLECTION", article: "ARTICLE", lookbook: "LOOKBOOK" } as const;
type Db = Prisma.TransactionClient;

export type ContentItem = {
  /** "kind:ref". The ref is the live record, or "new-…" until first published. */
  key: string;
  kind: ContentKind;
  ref: string;
  kindLabel: string;
  title: string;
  status: "Published" | "Live + draft" | "Draft" | "Withdrawn" | "Hidden";
  campaignId: string | null;
  /** Sent back with a change, so two managers cannot overwrite each other. */
  token: string;
  live: ContentInput | null;
  draft: ContentInput | null;
};

const parse = (value: unknown): ContentInput | null => {
  const result = contentInput.safeParse(value);
  return result.success ? result.data : null;
};

async function load(db: Db): Promise<ContentItem[]> {
  const [slides, stories, looks, placements, pages, collections] = await Promise.all([
    db.heroSlide.findMany({ orderBy: [{ story: "asc" }, { code: "asc" }] }),
    db.story.findMany({ orderBy: [{ position: "asc" }, { title: "asc" }] }),
    db.look.findMany({ orderBy: [{ position: "asc" }, { title: "asc" }], include: { pieces: { orderBy: { position: "asc" } } } }),
    db.placement.findMany({
      where: { targetType: { in: ["banner", "collection", "article", "lookbook"] } },
      include: { campaign: { select: { paused: true, deletedAt: true, startsAt: true, endsAt: true } } },
    }),
    db.contentPage.findMany(),
    db.collection.findMany({ select: { id: true, slug: true } }),
  ]);
  const pageBySlug = new Map(pages.map((p) => [p.slug, p]));
  const placementOf = new Map(placements.map((p) => [`${p.targetType}:${p.targetRef}`, p]));
  const now = new Date();

  const item = (kind: ContentKind, ref: string, live: ContentInput | null, liveOn: boolean, version: number, title: string): ContentItem => {
    const key = `${kind}:${ref}`;
    const page = pageBySlug.get(key);
    const placement = placementOf.get(key);
    const draft = parse(page?.draft);
    const stopped = placement?.campaign ? !isRunning(placement.campaign, now) : false;
    return {
      key,
      kind,
      ref,
      kindLabel: kindLabel(kind),
      title: draft?.title ?? title,
      status: !liveOn ? (live ? "Withdrawn" : "Draft") : stopped ? "Hidden" : draft ? "Live + draft" : "Published",
      campaignId: placement?.campaignId ?? null,
      token: `${version}|${page?.updatedAt.getTime() ?? 0}`,
      live: live && { ...live, campaignId: placement?.campaignId ?? null },
      draft,
    };
  };

  const destination = (s: (typeof slides)[number]): { destination: "keep" | "product" | "collection" | "maker" | "page"; target: string } => {
    if (s.primaryKind === "PRODUCT" && s.productId) return { destination: "product", target: s.productId };
    if (s.primaryKind === "WEAVER" && s.weaverId) return { destination: "maker", target: s.weaverId };
    if (s.primaryKind === "PATH") {
      const collection = collections.find((c) => collectionHref(c.slug) === s.primaryRef);
      if (collection) return { destination: "collection", target: collection.id };
      if (PAGES.some((p) => p.value === s.primaryRef)) return { destination: "page", target: s.primaryRef ?? "" };
    }
    return { destination: "keep", target: "" };
  };

  const items: ContentItem[] = [
    ...slides.map((s) =>
      item(
        "banner",
        s.id,
        { kind: "banner", title: s.headline, body: s.body, story: s.story, linkLabel: s.primaryLabel, ...destination(s), mediaId: s.mediaId, pinned: s.pinned, campaignId: null },
        !s.paused,
        s.version,
        s.headline,
      ),
    ),
    ...stories.map((s) =>
      item(
        "article",
        s.id,
        // A live article without a product still shows; saving it asks for one.
        { kind: "article", title: s.title, standfirst: s.standfirst, heading: s.heading, bodyOne: s.bodyOne, bodyTwo: s.bodyTwo, storyKind: s.kind, productId: s.productId ?? "", position: s.position || 1, campaignId: null },
        s.status === "PUBLISHED",
        s.version,
        s.title,
      ),
    ),
    ...looks.map((l) =>
      item(
        "lookbook",
        l.id,
        { kind: "lookbook", title: l.title, occasion: l.occasion, styling: l.styling, pieces: l.pieces.map((p) => ({ productId: p.productId, optional: p.optional })), position: l.position || 1, campaignId: null },
        l.status === "PUBLISHED",
        l.version,
        l.title,
      ),
    ),
  ];

  for (const page of pages) {
    const [kind, ref] = page.slug.split(":") as [ContentKind, string];
    if (kind === "collection" && !ref.startsWith("new-")) {
      const live = parse(page.published);
      const placement = placementOf.get(page.slug);
      items.push(item("collection", ref, live, Boolean(live && placement?.active), 0, page.title));
    } else if (ref?.startsWith("new-")) {
      items.push(item(kind, ref, null, false, 0, page.title));
    }
  }
  return items;
}

/** Everything now public, for campaigns to choose from. */
export async function listPublishedContent(): Promise<ContentItem[]> {
  return (await load(getDb())).filter((i) => i.status === "Published" || i.status === "Live + draft" || i.status === "Hidden");
}

export async function listContent(actorId: string) {
  await assertPermission(actorId, GRANT);
  const db = getDb();
  const [items, products, collections, weavers, slides, campaigns] = await Promise.all([
    load(db),
    db.product.findMany({ where: publicProducts, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true, code: true, categoryId: true } }),
    db.collection.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.weaver.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.heroSlide.findMany({ orderBy: { code: "asc" }, include: { media: true, product: { select: { name: true } } } }),
    db.campaign.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true, paused: true } }),
  ]);
  // Approved artwork only: the pictures already used for banners.
  const artwork = new Map<string, { id: string; url: string; alt: string; product: string | null }>();
  for (const s of slides) {
    const known = artwork.get(s.mediaId);
    artwork.set(s.mediaId, { id: s.mediaId, url: mediaUrl(s.media.objectKey), alt: s.media.altText, product: known?.product ?? s.product?.name ?? null });
  }
  return { items, products: products.map((p) => ({ ...p, published: true })), collections, weavers, artwork: [...artwork.values()], campaigns };
}

export type ContentResult = { ok: true; key: string } | { ok: false; problem: "content" | "changed" | "target" | "artwork" | "campaign" | "featured" | "missing" };

const refuse = (problem: Exclude<ContentResult, { ok: true }>["problem"]): ContentResult => ({ ok: false, problem });

/** Keeps the public version as it is. `key` is null for new content. */
export async function saveDraft(actorId: string, key: string | null, token: string, raw: unknown): Promise<ContentResult> {
  const parsed = contentInput.safeParse(raw);
  if (!parsed.success) return refuse("content");
  const input = parsed.data;
  return getDb().$transaction(async (tx) => {
    await assertPermission(actorId, GRANT, tx);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('marketing.content'))`;
    const found = key ? (await load(tx)).find((i) => i.key === key) : null;
    if (key && (!found || found.kind !== input.kind)) return refuse("missing");
    if (found && found.token !== token) return refuse("changed");
    const slug = found?.key ?? `${input.kind}:new-${randomUUID()}`;
    await tx.contentPage.upsert({
      where: { slug },
      create: { slug, type: TYPE[input.kind], title: input.title, draft: input },
      update: { draft: input },
    });
    await audit(tx, actorId, { action: "content.draft", target: `content:${slug}`, after: { title: input.title } });
    return { ok: true, key: slug } as const;
  });
}

async function publicOnly(tx: Db, productIds: string[]): Promise<boolean> {
  return (await tx.product.count({ where: { ...publicProducts, id: { in: productIds } } })) === new Set(productIds).size;
}

async function freeSlug(title: string, taken: (slug: string) => Promise<unknown>): Promise<string> {
  const base = slugify(title) || "item";
  return (await taken(base)) ? `${base}-${randomUUID().slice(0, 6)}` : base;
}

/** Writes the live record. Returns its ID, or why it cannot be published. */
async function writeLive(tx: Db, input: ContentInput, ref: string | null): Promise<string | ContentResult> {
  if (input.kind === "banner") {
    const media = await tx.heroSlide.findMany({ where: { mediaId: input.mediaId }, select: { productId: true } });
    if (media.length === 0) return refuse("artwork");
    const current = ref ? await tx.heroSlide.findUnique({ where: { id: ref } }) : null;
    let link: Prisma.HeroSlideUncheckedUpdateInput = {};
    if (input.destination === "product") {
      if (!(await publicOnly(tx, [input.target]))) return refuse("target");
      // A product-linked picture must be that product's picture.
      const linked = media.flatMap((m) => m.productId ?? []);
      if (linked.length > 0 && !linked.includes(input.target)) return refuse("artwork");
      link = { productId: input.target, weaverId: null, primaryKind: "PRODUCT", primaryRef: null };
    } else if (input.destination === "maker") {
      if (!(await tx.weaver.findUnique({ where: { id: input.target }, select: { id: true } }))) return refuse("target");
      link = { productId: null, weaverId: input.target, primaryKind: "WEAVER", primaryRef: null };
    } else if (input.destination === "collection") {
      const collection = await tx.collection.findUnique({ where: { id: input.target }, select: { slug: true } });
      if (!collection) return refuse("target");
      link = { productId: null, weaverId: null, primaryKind: "PATH", primaryRef: collectionHref(collection.slug) };
    } else if (input.destination === "page") {
      if (!PAGES.some((p) => p.value === input.target)) return refuse("target");
      link = { productId: null, weaverId: null, primaryKind: "PATH", primaryRef: input.target };
    } else if (!current) return refuse("target");

    const data = { headline: input.title, body: input.body, story: input.story, primaryLabel: input.linkLabel, mediaId: input.mediaId, pinned: input.pinned, paused: false, ...link };
    if (current) {
      await tx.heroSlide.update({ where: { id: current.id }, data: { ...data, version: { increment: 1 } } });
      return current.id;
    }
    const made = await tx.heroSlide.create({ data: { ...(data as Prisma.HeroSlideUncheckedCreateInput), code: `MKT-${randomUUID().slice(0, 8)}` } });
    return made.id;
  }

  if (input.kind === "article") {
    if (!(await publicOnly(tx, [input.productId]))) return refuse("target");
    const data = { title: input.title, standfirst: input.standfirst, heading: input.heading, bodyOne: input.bodyOne, bodyTwo: input.bodyTwo, kind: input.storyKind, productId: input.productId, position: input.position, status: "PUBLISHED" as const };
    if (ref) {
      await tx.story.update({ where: { id: ref }, data: { ...data, version: { increment: 1 } } });
      return ref;
    }
    const slug = await freeSlug(input.title, (s) => tx.story.findUnique({ where: { slug: s }, select: { id: true } }));
    return (await tx.story.create({ data: { ...data, slug } })).id;
  }

  if (input.kind === "lookbook") {
    const ids = input.pieces.map((p) => p.productId);
    if (new Set(ids).size !== ids.length || !(await publicOnly(tx, ids))) return refuse("target");
    const data = { title: input.title, occasion: input.occasion, styling: input.styling, position: input.position, status: "PUBLISHED" as const };
    const pieces = input.pieces.map((p, position) => ({ ...p, position }));
    if (ref) {
      await tx.look.update({ where: { id: ref }, data: { ...data, version: { increment: 1 }, pieces: { deleteMany: {}, create: pieces } } });
      return ref;
    }
    const slug = await freeSlug(input.title, (s) => tx.look.findUnique({ where: { slug: s }, select: { id: true } }));
    return (await tx.look.create({ data: { ...data, slug, pieces: { create: pieces } } })).id;
  }

  if (!(await tx.collection.findUnique({ where: { id: input.collectionId }, select: { id: true } }))) return refuse("target");
  if (input.collectionId !== ref && (await tx.contentPage.findUnique({ where: { slug: `collection:${input.collectionId}` }, select: { id: true } }))) return refuse("featured");
  return input.collectionId;
}

/** Saves and makes it public in one step. */
export async function publishContent(actorId: string, key: string | null, token: string, raw: unknown): Promise<ContentResult> {
  const parsed = contentInput.safeParse(raw);
  if (!parsed.success) return refuse("content");
  const input = parsed.data;
  return getDb().$transaction(
    async (tx) => {
      await assertPermission(actorId, GRANT, tx);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('marketing.content'))`;
      const found = key ? (await load(tx)).find((i) => i.key === key) : null;
      if (key && (!found || found.kind !== input.kind)) return refuse("missing");
      if (found && found.token !== token) return refuse("changed");
      if (input.campaignId && input.campaignId !== found?.campaignId) {
        const campaign = await tx.campaign.findFirst({ where: { id: input.campaignId, paused: false, deletedAt: null }, select: { id: true } });
        if (!campaign) return refuse("campaign");
      }

      const oldRef = found && !found.ref.startsWith("new-") ? found.ref : null;
      const written = await writeLive(tx, input, oldRef);
      if (typeof written !== "string") return written;
      const slug = `${input.kind}:${written}`;

      const page = found ? await tx.contentPage.findUnique({ where: { slug: found.key } }) : null;
      const data = { slug, type: TYPE[input.kind], title: input.title, draft: Prisma.JsonNull, published: input, publishedAt: new Date() };
      const saved = page ? await tx.contentPage.update({ where: { id: page.id }, data }) : await tx.contentPage.upsert({ where: { slug }, create: data, update: data });

      // A featured collection is shown by its placement; other kinds need one only to carry a campaign.
      const placement = await tx.placement.findFirst({ where: { targetType: input.kind, targetRef: oldRef ?? written } });
      const slot = input.kind === "collection" ? FEATURED_SLOT : `content.${input.kind}`;
      const values = { slot, targetType: input.kind, targetRef: written, campaignId: input.campaignId, contentPageId: saved.id, active: true, position: input.kind === "banner" ? 0 : input.position };
      if (placement) await tx.placement.update({ where: { id: placement.id }, data: values });
      else if (input.kind === "collection" || input.campaignId) await tx.placement.create({ data: values });

      await audit(tx, actorId, { action: "content.publish", target: `content:${slug}`, before: found?.live ? { title: found.live.title } : undefined, after: { title: input.title } });
      return { ok: true, key: slug } as const;
    },
    { timeout: 30_000 },
  );
}

/** Takes it off the store. The record stays, and can be published again. */
export async function withdrawContent(actorId: string, key: string, token: string): Promise<ContentResult> {
  return getDb().$transaction(async (tx) => {
    await assertPermission(actorId, GRANT, tx);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('marketing.content'))`;
    const found = (await load(tx)).find((i) => i.key === key);
    if (!found || !found.live || found.status === "Withdrawn") return refuse("missing");
    if (found.token !== token) return refuse("changed");
    const version = { increment: 1 };
    if (found.kind === "banner") await tx.heroSlide.update({ where: { id: found.ref }, data: { paused: true, version } });
    if (found.kind === "article") await tx.story.update({ where: { id: found.ref }, data: { status: "PAUSED", version } });
    if (found.kind === "lookbook") await tx.look.update({ where: { id: found.ref }, data: { status: "PAUSED", version } });
    if (found.kind === "collection") {
      await tx.placement.updateMany({ where: { targetType: "collection", targetRef: found.ref }, data: { active: false } });
      // Touch the draft record so an older copy of the form is refused.
      await tx.contentPage.update({ where: { slug: found.key }, data: { updatedAt: new Date() } });
    }
    await audit(tx, actorId, { action: "content.withdraw", target: `content:${key}`, before: { title: found.title } });
    return { ok: true, key } as const;
  });
}
