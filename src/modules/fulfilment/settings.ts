import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { DEFAULT_END_OF_DAY, DEFAULT_PACKING_WAIT_MINUTES, STEP_MS } from "./rules";

/** Minutes before a confirmed order is packed. Human Support owns this setting. */
export async function getPackingWaitMs(db: Pick<ReturnType<typeof getDb>, "setting"> = getDb()): Promise<number> {
  const row = await db.setting.findUnique({ where: { key: "fulfilment.packingWaitMinutes" }, select: { value: true } });
  const minutes = z.number().int().min(0).max(1440).safeParse(row?.value);
  return (minutes.success ? minutes.data : DEFAULT_PACKING_WAIT_MINUTES) * 60_000;
}

/** The time between shipping steps for new orders. Human Support owns this setting. */
export async function getShippingStepMs(): Promise<number> {
  const row = await getDb().setting.findUnique({ where: { key: "fulfilment.shippingStepMinutes" }, select: { value: true } });
  const minutes = z.number().int().min(1).max(60).safeParse(row?.value);
  return minutes.success ? minutes.data * 60_000 : STEP_MS;
}

/** The India time of the safety net that starts a ready order the normal start missed. */
export async function getEndOfDayTime(): Promise<string> {
  const row = await getDb().setting.findUnique({ where: { key: "fulfilment.endOfDayShipping" }, select: { value: true } });
  const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).safeParse(row?.value);
  return time.success ? time.data : DEFAULT_END_OF_DAY;
}
