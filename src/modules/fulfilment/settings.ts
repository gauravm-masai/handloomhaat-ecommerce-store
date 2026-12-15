import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { DEFAULT_PACKING_WAIT_MINUTES } from "./rules";

/** Minutes before a confirmed order is packed. Human Support owns this setting. */
export async function getPackingWaitMs(db: Pick<ReturnType<typeof getDb>, "setting"> = getDb()): Promise<number> {
  const row = await db.setting.findUnique({ where: { key: "fulfilment.packingWaitMinutes" }, select: { value: true } });
  const minutes = z.number().int().min(0).max(1440).safeParse(row?.value);
  return (minutes.success ? minutes.data : DEFAULT_PACKING_WAIT_MINUTES) * 60_000;
}
