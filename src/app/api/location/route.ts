import { NextResponse } from "next/server";
import { getShopperId } from "@/lib/session";
import { lookupLocation, type LocationResult } from "@/modules/location/service";

const STATUS: Record<LocationResult["kind"], number> = { found: 200, outside: 200, invalid: 400, busy: 429, unavailable: 503 };
// Where someone is: nothing on the way may keep a copy.
const reply = (result: LocationResult | { kind: "signin" }, status?: number) =>
  NextResponse.json(result, { status: status ?? (result.kind === "signin" ? 401 : STATUS[result.kind]), headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return reply({ kind: "invalid" });
  const customerId = await getShopperId();
  if (!customerId) return reply({ kind: "signin" });
  if (Number(request.headers.get("content-length") ?? 0) > 512) return reply({ kind: "invalid" });
  try {
    return reply(await lookupLocation(customerId, await request.json()));
  } catch {
    return reply({ kind: "unavailable" });
  }
}
