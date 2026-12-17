import { NextResponse } from "next/server";
import { getSuggestions } from "@/modules/storefront/listing";

/** Names for the search box. Open to guests; no AI. A member may see member-only pieces, so nothing is cached. */
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 80);
  try {
    return NextResponse.json(await getSuggestions(q), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ total: 0, items: [] }, { status: 503 });
  }
}
