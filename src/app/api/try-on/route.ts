import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getShopperId } from "@/lib/session";
import { recordStep, VISITOR_COOKIE, VISITOR_PATTERN } from "@/modules/funnel/record";
import { MAX_UPLOAD_BYTES } from "@/modules/tryon/rules";
import { createPreview, type PreviewResult } from "@/modules/tryon/service";

export const maxDuration = 120;

const STATUS: Record<PreviewResult["kind"], number> = {
  preview: 200, signin: 401, underage: 403, consent: 403, expired: 409, duplicate: 409,
  ineligible: 404, invalid: 400, photo: 400, limit: 429, unavailable: 503,
};
// A preview is private: nothing on the way may keep a copy.
const reply = (result: PreviewResult) => NextResponse.json(result, { status: STATUS[result.kind], headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return reply({ kind: "invalid" });
  // Refused before the upload is read: guests, and bodies larger than one photo and its few fields.
  const customerId = await getShopperId();
  if (!customerId) return reply({ kind: "signin" });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 16_384) return reply({ kind: "photo" });
  try {
    const form = await request.formData();
    const photo = form.get("photo");
    if (!(photo instanceof File)) return reply({ kind: "photo" });
    const fields = Object.fromEntries([...form].filter(([key]) => key !== "photo"));
    const result = await createPreview(customerId, fields, Buffer.from(await photo.arrayBuffer()));
    if (result.kind === "preview") {
      const visitor = (await cookies()).get(VISITOR_COOKIE)?.value;
      if (visitor && VISITOR_PATTERN.test(visitor)) await recordStep(visitor, "TRY_ON", `${visitor}:TRY_ON:${String(fields.requestKey)}`);
    }
    return reply(result);
  } catch {
    return reply({ kind: "unavailable" });
  }
}
