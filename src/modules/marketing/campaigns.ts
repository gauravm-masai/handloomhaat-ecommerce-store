import "server-only";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { listPublishedContent } from "./content";
import { tierMembers } from "./members";
import { audienceColumns, audienceKey, campaignInput, type AudienceKey } from "./rules";
import { isRunning } from "./visibility";

const GRANT = "marketing.campaign.manage";

export type CampaignRow = {
  id: string;
  name: string;
  audience: AudienceKey;
  live: boolean;
  placements: { key: string; title: string; kindLabel: string }[];
  offers: { id: string; name: string; code: string | null; audience: AudienceKey; live: boolean }[];
};

export type CampaignChoices = {
  placements: { key: string; title: string; kindLabel: string }[];
  offers: { id: string; name: string; code: string | null }[];
};

export async function listCampaigns(actorId: string): Promise<{ rows: CampaignRow[]; choices: CampaignChoices }> {
  await assertPermission(actorId, GRANT);
  const db = getDb();
  const now = new Date();
  const [campaigns, content, free] = await Promise.all([
    db.campaign.findMany({
      where: { deletedAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: { placements: { where: { targetRef: { not: "" } }, select: { targetType: true, targetRef: true } }, offers: { orderBy: { name: "asc" } } },
    }),
    listPublishedContent(),
    db.offer.findMany({ where: { campaignId: null, active: true, endsAt: { gt: now } }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true } }),
  ]);
  const byKey = new Map(content.map((c) => [c.key, c]));
  return {
    rows: campaigns.map((c) => ({
      id: c.id,
      name: c.name,
      audience: audienceKey(c),
      live: isRunning(c, now),
      placements: c.placements.flatMap((p) => {
        const item = byKey.get(`${p.targetType}:${p.targetRef}`);
        return item ? [{ key: item.key, title: item.title, kindLabel: item.kindLabel }] : [];
      }),
      offers: c.offers.map((o) => ({ id: o.id, name: o.name, code: o.code, audience: audienceKey(o), live: o.active && o.startsAt <= now && o.endsAt > now })),
    })),
    choices: {
      placements: content.filter((c) => !c.campaignId).map(({ key, title, kindLabel }) => ({ key, title, kindLabel })),
      offers: free,
    },
  };
}

export type CampaignResult = { ok: true } | { ok: false; problem: "name" | "duplicate" | "choice" | "state" };

/** Saves the campaign, its placements, its offers and the simulated messages together. It is live at once. */
export async function createCampaign(actorId: string, raw: unknown, now = new Date()): Promise<CampaignResult> {
  const parsed = campaignInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "name" };
  const input = parsed.data;
  const content = await listPublishedContent();
  return getDb().$transaction(
    async (tx) => {
      await assertPermission(actorId, GRANT, tx);
      // One create at a time, so two sends cannot make two campaigns of one name or share a placement.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('marketing.campaign'))`;
      if (await tx.campaign.findUnique({ where: { id: input.id }, select: { id: true } })) return { ok: true } as const;
      if (await tx.campaign.findFirst({ where: { name: { equals: input.name, mode: "insensitive" }, deletedAt: null, paused: false }, select: { id: true } }))
        return { ok: false, problem: "duplicate" } as const;

      const offers = await tx.offer.findMany({ where: { id: { in: input.offerIds }, campaignId: null, active: true }, select: { id: true } });
      if (offers.length !== input.offerIds.length) return { ok: false, problem: "choice" } as const;
      const items = input.placements.flatMap((key) => content.find((c) => c.key === key) ?? []);
      if (items.length !== input.placements.length) return { ok: false, problem: "choice" } as const;
      for (const item of items) {
        const taken = await tx.placement.findFirst({ where: { targetType: item.kind, targetRef: item.ref, campaignId: { not: null } }, select: { id: true } });
        if (taken) return { ok: false, problem: "choice" } as const;
      }

      const columns = audienceColumns(input.audience);
      await tx.campaign.create({ data: { id: input.id, name: input.name, ...columns, startsAt: now, endsAt: null } });
      for (const item of items) {
        const existing = await tx.placement.findFirst({ where: { targetType: item.kind, targetRef: item.ref }, select: { id: true } });
        if (existing) await tx.placement.update({ where: { id: existing.id }, data: { campaignId: input.id } });
        else await tx.placement.create({ data: { slot: `content.${item.kind}`, targetType: item.kind, targetRef: item.ref, campaignId: input.id } });
      }
      await tx.offer.updateMany({ where: { id: { in: input.offerIds } }, data: { campaignId: input.id } });

      // Simulated messages go to the Mail Outbox, only to shoppers who asked for them and are in the audience.
      const shoppers = await tx.customer.findMany({
        where: { status: "ACTIVE", marketingOptIn: true, ...(columns.audience === "MEMBERS" ? { membership: { isNot: null } } : {}) },
        select: { id: true, email: true, membership: { select: { id: true } } },
      });
      const inTier = columns.minTier ? await tierMembers(tx, columns.minTier, now) : null;
      await tx.mailMessage.createMany({
        data: shoppers
          .filter((s) => !inTier || (s.membership && inTier.has(s.membership.id)))
          .map((s) => ({
            eventKey: `campaign:${input.id}:${s.id}`,
            recipient: s.email,
            template: "campaign",
            subject: `${input.name} at HandloomHaat`,
            body: `${input.name} is now on at HandloomHaat. You receive this because you asked for our messages.`,
          })),
        skipDuplicates: true,
      });
      await audit(tx, actorId, { action: "campaign.create", target: `campaign:${input.id}`, after: { name: input.name, audience: input.audience, placements: input.placements, offers: input.offerIds } });
      return { ok: true } as const;
    },
    { timeout: 30_000 },
  );
}

/** Deactivate keeps the row as inactive; delete also takes it off the screens. Orders and reports keep their link. */
export async function stopCampaign(actorId: string, id: string, remove: boolean, now = new Date()): Promise<CampaignResult> {
  return getDb().$transaction(async (tx) => {
    await assertPermission(actorId, GRANT, tx);
    const changed = await tx.campaign.updateMany({
      where: { id, deletedAt: null, ...(remove ? {} : { paused: false }) },
      data: remove ? { paused: true, deletedAt: now } : { paused: true },
    });
    if (changed.count === 0) return { ok: false, problem: "state" } as const;
    await audit(tx, actorId, { action: remove ? "campaign.delete" : "campaign.deactivate", target: `campaign:${id}` });
    return { ok: true } as const;
  });
}
