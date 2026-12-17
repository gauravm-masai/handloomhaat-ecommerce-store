import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getShopperId } from "@/lib/session";
import { recordStep, VISITOR_COOKIE, VISITOR_PATTERN } from "@/modules/funnel/record";
import { askStylist, type StylistResult } from "@/modules/stylist/service";
import { MAX_UPLOAD_BYTES } from "@/modules/tryon/rules";
import { viewerKey } from "@/modules/tryon/service";

export const maxDuration = 60;

const STATUS: Record<StylistResult["kind"], number> = { answer: 200, signin: 401, consent: 403, aiConsent: 403, expired: 409, invalid: 400, photo: 400, limit: 429, unavailable: 503 };
// Private to one shopper: nothing on the way may keep a copy.
const reply = (result: StylistResult) => NextResponse.json(result, { status: STATUS[result.kind], headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return reply({ kind: "invalid" });
  // Refused before anything is read: guests, and bodies larger than one photo and its fields.
  const customerId = await getShopperId();
  if (!customerId) return reply({ kind: "signin" });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 16_384) return reply({ kind: "photo" });
  try {
    const form = await request.formData();
    const data: unknown = JSON.parse(String(form.get("data")));
    const photo = form.get("photo");
    const result = await askStylist(customerId, data, photo instanceof File ? Buffer.from(await photo.arrayBuffer()) : null, { viewer: viewerKey });
    if (result.kind === "answer") {
      const visitor = (await cookies()).get(VISITOR_COOKIE)?.value;
      if (visitor && VISITOR_PATTERN.test(visitor)) await recordStep(visitor, "STYLIST", `${visitor}:STYLIST:${(data as { requestKey: string }).requestKey}`);
    }
    return reply(result);
  } catch {
    return reply({ kind: "unavailable" });
  }
}
