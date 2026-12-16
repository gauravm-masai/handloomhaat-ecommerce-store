import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { istDate } from "@/modules/marketing/rules";
import { type PeriodQuery, resolvePeriod } from "./period";
import { type ProductQuery, type SoldLine, summarise, UNKNOWN } from "./products-rules";
import { windowOf } from "./service";

const snapshot = z.object({ category: z.string() });
const choices = z.object({ stitching: z.object({}).nullish(), customColour: z.string().nullish() });

/**
 * The lines of orders confirmed in the period, as bought. Exchange replacements
 * are left out, as they sell nothing new. Cancelled pieces stay, as the booking does.
 */
async function readLines(window: { gte: Date; lt: Date }): Promise<SoldLine[]> {
  const rows = await getDb().orderItem.findMany({
    where: { order: { confirmedAt: window, checkoutAttempt: { purpose: "PURCHASE" } } },
    select: {
      productId: true, productName: true, weaverId: true, weaverName: true, weave: true, fabric: true, state: true,
      productSnapshot: true, configSnapshot: true, quantity: true, unitPricePaise: true,
      discountPaise: true, pointsPaise: true, colourPaise: true, stitchingPaise: true, couponPaise: true,
      order: { select: { confirmedAt: true } },
    },
  });
  return rows.map((r) => {
    const bought = choices.safeParse(r.configSnapshot);
    const saved = snapshot.safeParse(r.productSnapshot);
    return {
      productId: r.productId,
      name: r.productName,
      at: r.order.confirmedAt,
      category: saved.success ? saved.data.category : UNKNOWN,
      weave: r.weave || UNKNOWN,
      fabric: r.fabric || UNKNOWN,
      state: r.state || UNKNOWN,
      makerId: r.weaverId,
      maker: r.weaverName,
      quantity: r.quantity,
      basePaise: Number(r.unitPricePaise) * r.quantity,
      discountPaise: Number(r.discountPaise),
      pointsPaise: Number(r.pointsPaise),
      colourPaise: Number(r.colourPaise),
      stitchingPaise: Number(r.stitchingPaise),
      couponPaise: Number(r.couponPaise),
      colour: bought.success && !!bought.data.customColour,
      stitched: bought.success && !!bought.data.stitching,
    };
  });
}

/** Demand by product and craft. Aggregates only; nothing is written. */
export async function getProducts(actorId: string, query: PeriodQuery & ProductQuery, now: Date = new Date()) {
  await assertPermission(actorId, "report.report.view");
  const period = resolvePeriod(query, istDate(now));
  return { period, refreshedAt: now, ...summarise(await readLines(windowOf(period)), query) };
}
export type Products = Awaited<ReturnType<typeof getProducts>>;
