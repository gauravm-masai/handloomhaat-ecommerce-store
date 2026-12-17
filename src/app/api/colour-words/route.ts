import { NextResponse } from "next/server";
import { getShopperId } from "@/lib/session";
import { colourFromWords, type ColourWordsResult } from "@/modules/studio/colour-words";

export const maxDuration = 60;

const STATUS: Record<ColourWordsResult["kind"], number> = {
  colour: 200, none: 200, signin: 401, aiConsent: 403, invalid: 400, duplicate: 409, limit: 429, unavailable: 503,
};
const reply = (result: ColourWordsResult) => NextResponse.json(result, { status: STATUS[result.kind], headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return reply({ kind: "invalid" });
  const customerId = await getShopperId();
  if (!customerId) return reply({ kind: "signin" });
  if (Number(request.headers.get("content-length") ?? 0) > 2048) return reply({ kind: "invalid" });
  try {
    return reply(await colourFromWords(customerId, await request.json()));
  } catch {
    return reply({ kind: "unavailable" });
  }
}
