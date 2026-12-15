// The picture beside sign-in comes from a placement, not from code. Uses a slot of its own,
// so the real placement and the pages being served are never touched.
import { existsSync } from "node:fs";
import { afterAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { loadAuthEditorial } from "@/modules/storefront/authEditorial";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

const db = getDb();
const slot = `auth.editorial.test-${Date.now()}`;
const place = (targetRef: string, position: number, extra: object = {}) =>
  db.placement.create({ data: { slot, position, targetType: "product", targetRef, ...extra } });

afterAll(async () => {
  await db.placement.deleteMany({ where: { slot } });
  await db.$disconnect();
});

describe("auth editorial placement", () => {
  it("is null when nothing is placed, so the form shows alone", async () => {
    expect(await loadAuthEditorial(slot)).toBeNull();
  });

  it("reads name, weave, state, weaver and the front picture from the product", async () => {
    const product = await db.product.findFirstOrThrow({
      where: { status: "PUBLISHED", memberOnly: false, weaverId: { not: null }, images: { some: {} } },
      include: { weaver: true, images: { where: { isTryOn: false, variantId: null }, orderBy: { position: "asc" }, take: 1 } },
    });
    await place(product.code, 0);
    const found = await loadAuthEditorial(slot);
    expect(found).toMatchObject({ name: product.name, weave: product.weave, state: product.state, weaver: { name: product.weaver!.name } });
    expect(found!.imageUrl).toContain(encodeURI(product.images[0].objectKey).replace(/\//g, "/"));
    expect(found!.alt).toBe(product.images[0].altText);
  });

  it("skips an unknown product, an inactive placement and a draft, and takes the next in order", async () => {
    await db.placement.deleteMany({ where: { slot } });
    const draft = await db.product.findFirst({ where: { status: { not: "PUBLISHED" } }, select: { code: true } });
    const good = await db.product.findFirstOrThrow({ where: { status: "PUBLISHED", memberOnly: false, images: { some: {} } }, select: { code: true, name: true } });
    await place("NO-SUCH-CODE", 0);
    await place(good.code, 1, { active: false });
    if (draft) await place(draft.code, 2);
    await place(good.code, 3);
    expect((await loadAuthEditorial(slot))?.name).toBe(good.name);
    await db.placement.updateMany({ where: { slot }, data: { active: false } });
    expect(await loadAuthEditorial(slot)).toBeNull();
  });
});
