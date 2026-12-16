// The staff product directory against the development database. It reads the catalogue
// and changes nothing in it; its fictional staff are removed afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { listProducts } from "@/modules/catalog/staff/products";

vi.mock("server-only", () => ({}));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const marker = `staffcatalog${Date.now()}`;
const actors: Record<string, string> = {};

async function actor(name: string, roleCode?: string) {
  const user = await db.staffUser.create({ data: { name, email: `${name}.${marker}@staff-test.invalid` }, select: { id: true } });
  if (roleCode) {
    const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
    await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
  }
  actors[name] = user.id;
}

beforeAll(async () => {
  await seedRoles(db);
  await actor("catalog", ROLE_CODES.catalog);
  await actor("marketing", ROLE_CODES.marketing);
  await actor("artisan", ROLE_CODES.artisanManager);
  await actor("nobody");
});

afterAll(async () => {
  await purgeStaff(db, marker);
  await db.$disconnect();
});

describe("staff product directory", () => {
  it("refuses someone without catalogue view access", async () => {
    await expect(listProducts(actors.nobody, {})).rejects.toThrow(AccessDenied);
  });

  it("shows prices to the Catalog Manager and Marketing, not to the Artisan Manager", async () => {
    for (const name of ["catalog", "marketing"]) {
      const list = await listProducts(actors[name], {});
      expect(list.showPrices, name).toBe(true);
      expect(list.rows.some((r) => r.pricePaise !== null), name).toBe(true);
    }
    const artisan = await listProducts(actors.artisan, {});
    expect(artisan.showPrices).toBe(false);
    expect(artisan.rows.every((r) => r.pricePaise === null)).toBe(true);
  });

  it("combines weave and fabric with AND", async () => {
    const list = await listProducts(actors.catalog, { weave: "Kanjeevaram", fabric: "Silk" });
    expect(list.total).toBe(await db.product.count({ where: { weave: "Kanjeevaram", fabric: "Silk" } }));
    expect(list.total).toBeGreaterThan(0);
    for (const row of list.rows) expect(row).toMatchObject({ weave: "Kanjeevaram", fabric: "Silk" });
  });

  it("finds a product by its SKU", async () => {
    const variant = await db.variant.findFirstOrThrow({ select: { sku: true, productId: true } });
    const list = await listProducts(actors.catalog, { q: variant.sku.toLowerCase() });
    expect(list.rows.map((r) => r.id)).toContain(variant.productId);
  });

  it("pages without repeating a product and clamps a page past the end", async () => {
    const [first, second] = await Promise.all([listProducts(actors.catalog, {}), listProducts(actors.catalog, { page: 2 })]);
    const ids = [...first.rows, ...second.rows].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    const beyond = await listProducts(actors.catalog, { page: 9999 });
    expect(beyond.page).toBe(beyond.pages);
    expect(beyond.rows.length).toBeGreaterThan(0);
  });
});
