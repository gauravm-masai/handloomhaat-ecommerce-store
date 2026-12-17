import { NextResponse } from "next/server";
import { getShopperId } from "@/lib/session";
import { createColourPreview, type ColourPreviewResult } from "@/modules/studio/colour-preview";

export const maxDuration = 120;

const STATUS: Record<ColourPreviewResult["kind"], number> = {
  preview: 200, exists: 200, signin: 401, aiConsent: 403, invalid: 400, duplicate: 409, limit: 429, unavailable: 503,
};
// A preview is private: nothing on the way may keep a copy.
const reply = (result: ColourPreviewResult) => NextResponse.json(result, { status: STATUS[result.kind], headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return reply({ kind: "invalid" });
  const customerId = await getShopperId();
  if (!customerId) return reply({ kind: "signin" });
  if (Number(request.headers.get("content-length") ?? 0) > 4096) return reply({ kind: "invalid" });
  try {
    return reply(await createColourPreview(customerId, await request.json()));
  } catch {
    return reply({ kind: "unavailable" });
  }
}
