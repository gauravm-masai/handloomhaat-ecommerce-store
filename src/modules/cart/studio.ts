import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { checkMeasurements } from "@/modules/checkout/contracts";
import { isMember } from "@/modules/loyalty/membership";
import { getProduct } from "@/modules/storefront/product";
import { MAX_QUANTITY, NOTE_MAX, configKey, lineConfigSchema, stitchChoiceSchema, type LineConfig, type StitchChoice } from "./config";
import { bagIsCurrent, inBagTransaction, validate } from "./service";

// The customisation studio's save (PRD-01 J08-J09). The browser sends only the
// shopper's choices; the server re-checks every one against the product, works
// out the measurements' validity itself, and decides what the line costs later.

export const PROFILE_LABEL_MAX = 60;

export const studioInput = z.object({
  lineId: z.uuid().optional(),
  slug: z.string().min(1).max(200),
  sku: z.string().min(1).max(200),
  stitching: stitchChoiceSchema.nullable(),
  customColour: z.string().max(80).nullable(),
  /** Measurement text as typed, in inches. Ignored when a saved profile is chosen. */
  measurements: z.record(z.string(), z.string().max(12)).nullable().default(null),
  profileId: z.uuid().nullable().default(null),
  /** Keep the typed measurements for next time under this name. */
  saveAs: z.string().trim().max(PROFILE_LABEL_MAX).nullable().default(null),
  note: z.string().max(NOTE_MAX).nullable().default(null),
  /** The bag version the shopper's screen showed. If the bag has moved on, nothing is saved. */
  expectedVersion: z.number().int().min(0).optional(),
});
export type StudioInput = z.infer<typeof studioInput>;

export type StudioFailure = "unavailable" | "invalid" | "limit" | "not_found" | "measurements" | "profile" | "stale";
export type StudioOutcome = { ok: true; lineId: string } | { ok: false; reason: StudioFailure; errors?: Record<string, string> };

/** A saved profile's values as the text the checker reads: whole quarter-inches back to inches. */
const quartersToText = (quarters: Record<string, number>) => Object.fromEntries(Object.entries(quarters).map(([k, q]) => [k, (q / 4).toString()]));

export type ProfileView = { id: string; label: string; version: number; measurements: Record<string, number> };

/** The shopper's own saved measurement profiles. Nobody else's are ever listed. */
export async function listProfiles(customerId: string): Promise<ProfileView[]> {
  const rows = await getDb().measurementProfile.findMany({ where: { customerId }, orderBy: { createdAt: "asc" } });
  return rows.flatMap((row) => {
    const parsed = z.record(z.string(), z.number().int()).safeParse(row.measurements);
    return parsed.success ? [{ id: row.id, label: row.label, version: row.version, measurements: parsed.data }] : [];
  });
}

/** One line of this shopper's bag, for editing. Another shopper's line looks like a missing one. */
export async function getStudioLine(customerId: string, lineId: string) {
  const row = await getDb().cartLine.findFirst({
    where: { id: lineId, customerId },
    include: { variant: { select: { sku: true, product: { select: { slug: true } } } } },
  });
  if (!row) return null;
  const config = lineConfigSchema.safeParse(row.configSnapshot);
  if (!config.success) return null;
  return { id: row.id, slug: row.variant.product.slug, sku: row.variant.sku, config: config.data, quantity: row.quantity };
}

/** Save the studio's choices as a new bag line, or as the new state of an existing one. */
export async function saveStudioLine(customerId: string, input: StudioInput): Promise<StudioOutcome> {
  const product = await getProduct(input.slug, await isMember(customerId));
  const variant = product?.variants.find((v) => v.sku === input.sku);
  if (!product || !variant) return { ok: false, reason: "unavailable" };
  const base = validate(product, { slug: input.slug, sku: input.sku, stitching: input.stitching, customColour: input.customColour, quantity: 1 });
  if (!base) return { ok: false, reason: "invalid" };

  const db = getDb();
  let config: LineConfig = { stitching: base.stitching, customColour: base.customColour };
  let newProfile: { label: string; quarters: Record<string, number> } | null = null;

  // Removing stitching clears its measurements and note: they are never kept.
  if (config.stitching) {
    const sleeveless = config.stitching.sleeves?.trim().toLowerCase() === "sleeveless";
    let typed = input.measurements ?? {};
    let profile: { id: string; version: number } | null = null;
    if (input.profileId) {
      const saved = await db.measurementProfile.findFirst({ where: { id: input.profileId, customerId } });
      const values = z.record(z.string(), z.number().int()).safeParse(saved?.measurements);
      if (!saved || !values.success) return { ok: false, reason: "profile" };
      typed = quartersToText(values.data);
      profile = { id: saved.id, version: saved.version };
    }
    const checked = checkMeasurements(typed, sleeveless);
    if (!checked.ok) return { ok: false, reason: "measurements", errors: checked.errors };
    if (!profile && input.saveAs) newProfile = { label: input.saveAs, quarters: checked.quarters };
    config = { ...config, measurements: checked.quarters, note: input.note?.trim() || null, profile };
  }

  const outcome = await inBagTransaction(customerId, async (tx) => {
    if (!(await bagIsCurrent(tx, customerId, input.expectedVersion))) return { ok: false, reason: "stale" } as const;
    if (newProfile) {
      const created = await tx.measurementProfile.create({ data: { customerId, label: newProfile.label, measurements: newProfile.quarters } });
      config = { ...config, profile: { id: created.id, version: created.version } };
    }
    // Each stitched line is its own: two people's measurements must stay apart.
    const key = config.stitching ? `${configKey(config)}|set:${randomUUID()}` : configKey(config);
    const price = BigInt(variant.pricePaise);

    if (!input.lineId) {
      const where = { customerId_variantId_configKey: { customerId, variantId: variant.id, configKey: key } };
      const existing = await tx.cartLine.findUnique({ where });
      if (existing) {
        if (existing.quantity + 1 > MAX_QUANTITY) return { ok: false, reason: "limit" } as const;
        await tx.cartLine.update({ where, data: { quantity: { increment: 1 } } });
        return { ok: true, lineId: existing.id } as const;
      }
      const line = await tx.cartLine.create({
        data: { customerId, variantId: variant.id, configKey: key, configSnapshot: config, quantity: 1, firstPricePaise: price },
      });
      return { ok: true, lineId: line.id } as const;
    }

    const own = await tx.cartLine.findFirst({ where: { id: input.lineId, customerId } });
    if (!own) return { ok: false, reason: "not_found" } as const;
    // Editing changes this line only. If its new choices equal another plain line, the two become one.
    const twin = config.stitching
      ? null
      : await tx.cartLine.findFirst({ where: { customerId, variantId: variant.id, configKey: key, NOT: { id: own.id } } });
    if (twin) {
      if (twin.quantity + own.quantity > MAX_QUANTITY) return { ok: false, reason: "limit" } as const;
      await tx.cartLine.update({ where: { id: twin.id }, data: { quantity: { increment: own.quantity } } });
      await tx.cartLine.delete({ where: { id: own.id } });
      return { ok: true, lineId: twin.id } as const;
    }
    await tx.cartLine.update({
      where: { id: own.id },
      data: {
        variantId: variant.id,
        configKey: key,
        configSnapshot: config,
        // The price to compare against is reset only when the shopper moves to another variant.
        ...(own.variantId === variant.id ? {} : { firstPricePaise: price }),
      },
    });
    return { ok: true, lineId: own.id } as const;
  });
  return outcome;
}

/**
 * The Edit dialog on the bag: change blouse choices or the custom colour of one line.
 * The browser sends only the new choices. Measurements, the note and the saved profile
 * are read from the line itself, so nothing about them is taken from the browser.
 * Turning stitching on for a line that has no measurements is refused ("measurements"):
 * the studio asks for those.
 */
export async function editBagLine(
  customerId: string,
  input: { lineId: string; stitching: StitchChoice | null; customColour: string | null; expectedVersion: number },
): Promise<StudioOutcome> {
  const line = await getStudioLine(customerId, input.lineId);
  if (!line) return { ok: false, reason: "not_found" };
  const { config } = line;

  let measurements: Record<string, string> | null = null;
  let profileId: string | null = null;
  if (input.stitching) {
    if (!config.measurements) return { ok: false, reason: "measurements", errors: {} };
    // Keep the link to the saved profile only while it still holds exactly these measurements.
    if (config.profile) {
      const saved = await getDb().measurementProfile.findFirst({ where: { id: config.profile.id, customerId } });
      const values = z.record(z.string(), z.number().int()).safeParse(saved?.measurements);
      if (saved && values.success && saved.version === config.profile.version) profileId = saved.id;
    }
    if (!profileId) measurements = quartersToText(config.measurements);
  }

  return saveStudioLine(customerId, {
    lineId: line.id,
    slug: line.slug,
    sku: line.sku,
    stitching: input.stitching,
    customColour: input.customColour,
    measurements,
    profileId,
    saveAs: null,
    note: input.stitching ? (config.note ?? null) : null,
    expectedVersion: input.expectedVersion,
  });
}
