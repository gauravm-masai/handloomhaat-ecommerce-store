// The four kinds of storefront content a manager publishes, and what each form holds.
import { z } from "zod";

export const KINDS = [
  { value: "banner", label: "Homepage banner" },
  { value: "collection", label: "Featured collection" },
  { value: "article", label: "Article" },
  { value: "lookbook", label: "Lookbook" },
] as const;
export type ContentKind = (typeof KINDS)[number]["value"];
export const kindLabel = (kind: ContentKind) => KINDS.find((k) => k.value === kind)?.label ?? kind;

/** Site pages a banner may open. A typed address is never accepted. */
export const PAGES = [
  { value: "/products", label: "All products" },
  { value: "/weavers", label: "Our weavers" },
  { value: "/stories", label: "Stories" },
  { value: "/lookbook", label: "Lookbook" },
] as const;

const text = (max: number) => z.string().trim().min(1).max(max);
const id = z.uuid();
const position = z.number().int().min(1).max(999);
const campaignId = id.nullable();

export const contentInput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("banner"),
    title: text(120),
    body: text(300),
    story: z.enum(["INSPIRE", "DISCOVER", "CONNECT"]),
    linkLabel: text(40),
    /** "keep" leaves an existing banner's link as it is. */
    destination: z.enum(["keep", "product", "collection", "maker", "page"]),
    target: z.string().max(60),
    mediaId: id,
    pinned: z.boolean(),
    campaignId,
  }),
  z.object({ kind: z.literal("collection"), title: text(80), body: text(300), collectionId: id, position, campaignId }),
  z.object({
    kind: z.literal("article"),
    title: text(120),
    standfirst: text(300),
    heading: text(120),
    bodyOne: text(3000),
    bodyTwo: text(3000),
    storyKind: z.enum(["MAKER", "TECHNIQUE", "OCCASION"]),
    productId: id,
    position,
    campaignId,
  }),
  z.object({
    kind: z.literal("lookbook"),
    title: text(120),
    occasion: text(40),
    styling: text(600),
    pieces: z.array(z.object({ productId: id, optional: z.boolean() })).min(1).max(8),
    position,
    campaignId,
  }),
]);
export type ContentInput = z.infer<typeof contentInput>;
