import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getShopperId } from "@/lib/session";
import { checkAttachment, discardAttachment, storeAttachment, type AttachmentMeta } from "@/modules/support/attachment";
import { replyToTicket } from "@/modules/support/tickets";

// The shopper's reply to their own ticket, with one optional photo or PDF.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const customerId = await getShopperId();
  if (!customerId) return NextResponse.json({ kind: "signin" }, { status: 401 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ kind: "invalid" }, { status: 400 });
  }

  let meta: AttachmentMeta | null = null;
  const file = form.get("attachment");
  if (file instanceof File && file.size > 0) {
    const check = await checkAttachment(file);
    if (!check.ok) return NextResponse.json({ kind: "invalid", errors: { attachment: check.error } }, { status: 400 });
    try {
      meta = await storeAttachment(customerId, file, check);
    } catch {
      return NextResponse.json({ kind: "upload_failed" }, { status: 502 });
    }
  }

  try {
    const outcome = await replyToTicket(customerId, (await params).id, form.get("text"), meta);
    // A file is kept only with a reply that really added it.
    if (meta && (outcome.kind !== "ok" || outcome.duplicate)) await discardAttachment(meta);
    if (outcome.kind === "ok") revalidatePath("/help");
    const status = outcome.kind === "ok" ? 200 : outcome.kind === "not_found" ? 404 : outcome.kind === "invalid" ? 400 : 409;
    return NextResponse.json(outcome, { status });
  } catch {
    if (meta) await discardAttachment(meta);
    return NextResponse.json({ kind: "error" }, { status: 500 });
  }
}
