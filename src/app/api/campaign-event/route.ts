import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { recordCampaignEvent } from "@/modules/funnel/campaign-events";
import { VISITOR_COOKIE, VISITOR_PATTERN } from "@/modules/funnel/record";

// Open to guests. The browser says only which campaign and whether it was seen or followed.
// The server checks that the campaign is running, so nothing else can be counted.
const input = z.object({ campaignId: z.uuid(), kind: z.enum(["VIEW", "CLICK"]) });
const done = () => new NextResponse(null, { status: 204 });

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done();
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return done();

  const held = (await cookies()).get(VISITOR_COOKIE)?.value;
  const visitorId = held && VISITOR_PATTERN.test(held) ? held : crypto.randomUUID();
  await recordCampaignEvent(visitorId, parsed.data.campaignId, parsed.data.kind);

  const response = done();
  response.cookies.set(VISITOR_COOKIE, visitorId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 86_400 });
  return response;
}
