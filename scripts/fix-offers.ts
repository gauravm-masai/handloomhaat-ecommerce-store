// Tidies the live promotions (items 16, 17 and 19 of the discovery review).
//   npx tsx --conditions=react-server scripts/fix-offers.ts          previews
//   npx tsx --conditions=react-server scripts/fix-offers.ts --apply  writes
// Nothing is deleted. A retired offer is only switched off, so its history and any past
// redemptions stay; a campaign left with no live offer is paused. Past campaigns are untouched.
import { existsSync } from "node:fs";
import { getDb } from "../src/lib/db";

if (existsSync(".env")) process.loadEnvFile(".env");
const apply = process.argv.includes("--apply");
const db = getDb();

// Kept offers: renamed from "Campaign N" to what the customer gets.
const RENAME: Record<string, string> = {
  "Winter Shawls 19": "Winter Shawls: 25% off",
  "Wedding Season 18": "Wedding Season: 20% off",
  "Member Preview 14": "Gold Member Preview: 25% off",
  "New Year Looms 23": "New Year: ₹1,000 off",
  "New Year Looms 20": "New Year: 5% off",
};
// Same eligibility as a kept offer and never better for the customer, so it only competes with it.
const RETIRE = ["Winter Shawls 16", "Winter Shawls 13", "Wedding Season 15", "Member Preview 17", "Pongal Edit 21", "Spring Collection 22"];

const shawls = await db.product.findMany({ where: { category: { slug: "accessories-shawls" } }, select: { id: true } });
const names = [...Object.keys(RENAME), ...RETIRE, "Winter Shawls 24", "Wedding Season 25"];
const offers = await db.offer.findMany({ where: { name: { in: names } }, select: { id: true, name: true, active: true, campaignId: true, _count: { select: { redemptions: true, products: true } } } });
const byName = new Map(offers.map((o) => [o.name, o]));
for (const n of names) if (!byName.has(n)) throw new Error(`Offer "${n}" not found; the data has changed, so nothing was done.`);

console.log(`Shawl products for Winter Shawls: ${shawls.length}`);
for (const [from, to] of Object.entries(RENAME)) console.log(`RENAME  "${from}" -> "${to}" (${byName.get(from)!._count.redemptions} redeemed)`);
for (const n of RETIRE) console.log(`RETIRE  "${n}" (${byName.get(n)!._count.redemptions} redeemed)`);
console.log(`SCOPE   "Winter Shawls 19" -> the ${shawls.length} products in Accessories > Shawls only`);

if (!apply) {
  console.log("Preview only. Re-run with --apply to write.");
} else {
  await db.$transaction(async (tx) => {
    for (const [from, to] of Object.entries(RENAME)) await tx.offer.update({ where: { id: byName.get(from)!.id }, data: { name: to } });
    const winter = byName.get("Winter Shawls 19")!;
    await tx.offerProduct.deleteMany({ where: { offerId: winter.id } });
    await tx.offerProduct.createMany({ data: shawls.map((p) => ({ offerId: winter.id, productId: p.id })) });
    await tx.offer.update({ where: { id: winter.id }, data: { ruleVersion: { increment: 1 } } });
    for (const n of RETIRE) await tx.offer.update({ where: { id: byName.get(n)!.id }, data: { active: false } });
    // A campaign with no live offer left is paused, so it does not show empty.
    for (const name of ["Pongal Edit", "Spring Collection"]) await tx.campaign.updateMany({ where: { name, deletedAt: null }, data: { paused: true } });
  });
  console.log("Done.");
}
await db.$disconnect();
