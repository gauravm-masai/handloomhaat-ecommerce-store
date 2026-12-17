import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getShopperId } from "@/lib/session";
import { checkEvidence, discardEvidence, storeEvidence } from "@/modules/returns/evidence";
import { createReturn, type EvidenceMeta, type ReturnOutcome } from "@/modules/returns/service";

// A multipart form: the choices and one optional photo. Who the shopper is and
// whether the line may be returned are decided here, never taken from the form.
export async function POST(request: Request) {
  const customerId = await getShopperId();
  if (!customerId) return NextResponse.json({ kind: "signin" }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ kind: "invalid", errors: {} }, { status: 400 });
  }
  const raw = { orderId: form.get("orderId"), itemId: form.get("itemId"), remedy: form.get("remedy"), reason: form.get("reason"), note: form.get("note") ?? "" };
  const file = form.get("evidence");

  let meta: EvidenceMeta | null = null;
  if (file instanceof File && file.size > 0) {
    const check = await checkEvidence(file);
    if (!check.ok) return NextResponse.json({ kind: "invalid", errors: { evidence: check.error } }, { status: 400 });
    try {
      meta = await storeEvidence(customerId, file, check);
    } catch {
      // Nothing was saved. The form stays as it is on screen and the shopper can send it again.
      return NextResponse.json({ kind: "upload_failed" }, { status: 502 });
    }
  }

  let outcome: ReturnOutcome;
  try {
    outcome = await createReturn(customerId, raw, meta);
  } catch {
    if (meta) await discardEvidence(meta);
    return NextResponse.json({ kind: "error" }, { status: 500 });
  }
  // A photo is kept only with a request that was really created.
  if (outcome.kind !== "created" && meta) await discardEvidence(meta);
  if (outcome.kind === "created") revalidatePath("/account/orders", "layout");
  const status = outcome.kind === "created" || outcome.kind === "existing" ? 200 : outcome.kind === "not_found" ? 404 : outcome.kind === "invalid" ? 400 : 409;
  return NextResponse.json(outcome, { status });
}
