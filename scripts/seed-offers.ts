// Adds the sample campaign, offers and navigation links the membership demo uses.
// Run from the project root:   npm run seed:offers
// Safe to run again: an offer or link that already exists is left exactly as it is.
// Settings and wording come from `npm run seed:content`; run that first.

import { existsSync } from "node:fs";
import { getDb } from "../src/lib/db";

if (existsSync(".env")) process.loadEnvFile(".env");

const IST = (iso: string) => new Date(`${iso}+05:30`);
const rupees = (n: number) => BigInt(n * 100);

try {
  const db = getDb();
  const collection = async (slug: string) => (await db.collection.findUnique({ where: { slug }, select: { id: true } }))?.id ?? null;

  // One campaign groups the three live offers. Pausing it pauses them (PRD-05 J02).
  let campaign = await db.campaign.findFirst({ where: { name: "December festive edit" } });
  campaign ??= await db.campaign.create({
    data: { name: "December festive edit", audience: "EVERYONE", startsAt: IST("2026-12-01T00:00:00"), endsAt: IST("2027-01-06T00:00:00") },
  });

  type Plan = {
    name: string;
    code: string | null;
    type: "FIXED" | "PERCENT";
    amount?: bigint;
    percentBps?: number;
    cap?: bigint;
    min: bigint;
    audience?: "EVERYONE" | "SIGNED_IN" | "MEMBERS";
    minTier?: "SILVER" | "GOLD" | "PLATINUM";
    collection?: string;
    campaign?: boolean;
    startsAt?: Date;
    endsAt?: Date;
    totalLimit?: number;
  };
  const plans: Plan[] = [
    { name: "Everyday handloom edit", code: null, type: "FIXED", amount: rupees(300), min: rupees(2000), collection: "everyday-handloom", campaign: true },
    { name: "Wedding silk edit", code: "WEAVE10", type: "PERCENT", percentBps: 1000, cap: rupees(2000), min: rupees(5000), collection: "wedding-edit", campaign: true },
    { name: "Gold and Platinum festive offer", code: "GOLD1800", type: "FIXED", amount: rupees(1800), min: rupees(12000), audience: "MEMBERS", minTier: "GOLD", collection: "festive-picks", campaign: true },
    // Two codes that exist only to show the rejection messages in the demo: one ended, one with no uses left.
    { name: "Demo: an offer that has ended", code: "EXPIRED", type: "FIXED", amount: rupees(100), min: 0n, startsAt: IST("2026-10-01T00:00:00"), endsAt: IST("2026-11-01T00:00:00") },
    { name: "Demo: an offer with no uses left", code: "USED", type: "FIXED", amount: rupees(100), min: 0n, totalLimit: 0 },
  ];

  let created = 0;
  for (const p of plans) {
    const exists = await db.offer.findFirst({ where: p.code ? { code: p.code } : { name: p.name, code: null }, select: { id: true } });
    if (exists) continue;
    const collectionId = p.collection ? await collection(p.collection) : null;
    await db.offer.create({
      data: {
        name: p.name,
        code: p.code,
        type: p.type,
        amountPaise: p.amount ?? null,
        percentBps: p.percentBps ?? null,
        maxDiscountPaise: p.cap ?? null,
        minSpendPaise: p.min,
        audience: p.audience ?? "EVERYONE",
        minTier: p.minTier ?? null,
        startsAt: p.startsAt ?? IST("2026-12-01T00:00:00"),
        endsAt: p.endsAt ?? IST("2027-01-06T00:00:00"),
        totalLimit: p.totalLimit ?? null,
        campaignId: p.campaign ? campaign.id : null,
        collections: collectionId ? { create: [{ collectionId }] } : undefined,
      },
    });
    created++;
  }

  // Navigation: two header links, and two under the footer's Account group.
  let links = 0;
  const header = await db.navItem.findMany({ where: { menu: "HEADER", parentId: null }, select: { href: true, position: true } });
  let next = Math.max(-1, ...header.map((h) => h.position)) + 1;
  for (const [label, href] of [["Membership", "/membership"], ["Offers", "/offers"]] as const) {
    if (header.some((h) => h.href === href)) continue;
    await db.navItem.create({ data: { menu: "HEADER", label, href, position: next++ } });
    links++;
  }
  const account = await db.navItem.findFirst({ where: { menu: "FOOTER", parentId: null, label: "Account" }, include: { children: { select: { href: true, position: true } } } });
  if (account) {
    let at = Math.max(-1, ...account.children.map((c) => c.position)) + 1;
    for (const [label, href] of [["Membership", "/membership"], ["Offers", "/offers"]] as const) {
      if (account.children.some((c) => c.href === href)) continue;
      await db.navItem.create({ data: { menu: "FOOTER", parentId: account.id, label, href, position: at++ } });
      links++;
    }
  }
  console.log(`Offers added: ${created}. Navigation links added: ${links}.`);
  await db.$disconnect();
} catch (error) {
  console.error(error instanceof Error ? error.message : "seed failed");
  process.exitCode = 1;
}
