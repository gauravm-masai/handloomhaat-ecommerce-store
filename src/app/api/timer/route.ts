// The protected worker Supabase Cron calls every minute. It takes no input and can
// only move work that is already due, so calling it twice changes nothing more.
import { createHash, timingSafeEqual } from "node:crypto";
import { advanceDueWork } from "@/modules/fulfilment/service";

export const maxDuration = 60;

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.TIMER_SECRET;
  // With no secret set the route is closed, never open.
  if (!secret || !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
    return Response.json({ error: "unauthorised" }, { status: 401 });
  }
  return Response.json(await advanceDueWork());
}
