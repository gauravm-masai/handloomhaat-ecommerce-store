import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getShopperId } from "@/lib/session";
import { checkAttachment, discardAttachment, storeAttachment, type AttachmentMeta } from "@/modules/support/attachment";
import { createTicket } from "@/modules/support/tickets";

// A multipart form: the details and one optional photo or PDF. A failed upload
// saves nothing, so the shopper sends the same form again and gets one ticket.
export async function POST(request: Request) {
  const customerId = await getShopperId();
  if (!customerId) return NextResponse.json({ kind: "signin" }, { status: 401 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ kind: "invalid", errors: {} }, { status: 400 });
  }
  const opt = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" && v ? v : undefined;
  };
  // Text that is not JSON fails the schema, like any other altered chat.
  const json = (v: string | undefined): unknown => {
    if (v === undefined) return undefined;
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  };
  const raw = {
    requestKey: opt("requestKey"),
    topic: opt("topic"),
    text: opt("text") ?? "",
    orderId: opt("orderId"),
    lineId: opt("lineId"),
    chat: json(opt("chat")),
    human: form.get("human") === "1",
  };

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
    const outcome = await createTicket(customerId, raw, meta);
    // A file is kept only with a ticket that was really created.
    if (outcome.kind !== "created" && meta) await discardAttachment(meta);
    if (outcome.kind === "created") revalidatePath("/help");
    const status = outcome.kind === "created" || outcome.kind === "existing" ? 200 : outcome.kind === "not_found" ? 404 : 400;
    return NextResponse.json(outcome, { status });
  } catch {
    if (meta) await discardAttachment(meta);
    return NextResponse.json({ kind: "error" }, { status: 500 });
  }
}
