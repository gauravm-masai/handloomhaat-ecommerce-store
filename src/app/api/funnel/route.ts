import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { recordStep, VISITOR_COOKIE, VISITOR_PATTERN } from "@/modules/funnel/record";

// Open to guests. The browser says only which step and which page. It cannot say
// that an order was placed: that step is written by the payment action.
const input = z.object({ step: z.enum(["PRODUCT_VIEW", "CART", "CHECKOUT"]), page: z.string().max(200) });
const done = () => new NextResponse(null, { status: 204 });

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done();
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return done();

  const held = (await cookies()).get(VISITOR_COOKIE)?.value;
  const visitorId = held && VISITOR_PATTERN.test(held) ? held : crypto.randomUUID();
  const now = new Date();
  // One row a minute for the same page, however often it is reloaded.
  await recordStep(visitorId, parsed.data.step, `${visitorId}:${parsed.data.step}:${parsed.data.page}:${Math.floor(now.getTime() / 60_000)}`, now);

  const response = done();
  response.cookies.set(VISITOR_COOKIE, visitorId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 86_400 });
  return response;
}
