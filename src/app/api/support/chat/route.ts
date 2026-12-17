import { NextResponse } from "next/server";
import { getShopperId } from "@/lib/session";
import { sendSupportMessage } from "@/modules/support/chat";

// Signed-in shoppers only. The browser sends text and, optionally, which order and
// line it is about; ownership, the allowance and every answer are decided here.
export async function POST(request: Request) {
  const customerId = await getShopperId();
  if (!customerId) return NextResponse.json({ kind: "signin" }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ kind: "invalid" }, { status: 400 });
  }
  try {
    const result = await sendSupportMessage(customerId, body);
    const status = result.kind === "answer" ? 200 : result.kind === "limit" ? 429 : result.kind === "aiConsent" ? 403 : result.kind === "unavailable" ? 503 : result.kind === "not_found" ? 404 : 400;
    return NextResponse.json(result, { status });
  } catch {
    return NextResponse.json({ kind: "unavailable" }, { status: 503 });
  }
}
