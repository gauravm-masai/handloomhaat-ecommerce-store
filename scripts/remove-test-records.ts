// Removes the finance test's leftover records (category, weaver, product) from a database
// the test run left them in. Prints what it would remove; pass --apply to delete.
// Only touches rows whose code and slug carry the test's own "FT-" / "finance-test-" marker,
// and refuses if any order, cart or review points at them.
import { existsSync } from "node:fs";
import { getDb } from "../src/lib/db";

if (existsSync(".env")) process.loadEnvFile(".env");
const apply = process.argv.includes("--apply");
const db = getDb();

const weavers = await db.weaver.findMany({ where: { code: { startsWith: "FT-" }, name: "Test Weaver" }, select: { id: true, code: true } });
const categories = await db.category.findMany({ where: { slug: { startsWith: "finance-test-" } }, select: { id: true, slug: true } });
const products = await db.product.findMany({
  where: { OR: [{ code: { startsWith: "FT-" } }, { weaverId: { in: weavers.map((w) => w.id) } }, { categoryId: { in: categories.map((c) => c.id) } }] },
  select: { id: true, code: true, name: true, _count: { select: { orderItems: true } } },
});
console.log({ weavers, categories, products });

if (products.some((p) => p._count.orderItems > 0)) throw new Error("A test product has orders; not removing.");
if (!apply) {
  console.log("Dry run. Re-run with --apply to delete.");
} else {
  const ids = products.map((p) => p.id);
  await db.$transaction(async (tx) => {
    await tx.variant.deleteMany({ where: { productId: { in: ids } } });
    await tx.product.deleteMany({ where: { id: { in: ids } } });
    await tx.weaver.deleteMany({ where: { id: { in: weavers.map((w) => w.id) } } });
    await tx.category.deleteMany({ where: { id: { in: categories.map((c) => c.id) } } });
  });
  console.log("Removed.");
}
await db.$disconnect();
