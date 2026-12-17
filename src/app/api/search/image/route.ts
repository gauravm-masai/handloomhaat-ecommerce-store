import { NextResponse } from "next/server";
import { getShopperId } from "@/lib/session";
import { searchByImage, type ImageSearchResult } from "@/modules/search/image";
import { MAX_UPLOAD_BYTES } from "@/modules/tryon/rules";

export const maxDuration = 60;

const STATUS: Record<ImageSearchResult["kind"], number> = { matches: 200, signin: 401, consent: 403, aiConsent: 403, expired: 409, invalid: 400, photo: 400, limit: 429, unavailable: 503 };
// Private to one shopper: nothing on the way may keep a copy.
const reply = (result: ImageSearchResult) => NextResponse.json(result, { status: STATUS[result.kind], headers: { "Cache-Control": "private, no-store" } });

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
    return reply(await searchByImage(customerId, fields, Buffer.from(await photo.arrayBuffer())));
  } catch {
    return reply({ kind: "unavailable" });
  }
}
