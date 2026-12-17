import { revalidatePath } from "next/cache";
import { NextResponse, after } from "next/server";
import { getShopperId } from "@/lib/session";
import { checkPhoto, discardPhotos, storePhoto, type PhotoMeta } from "@/modules/reviews/photos";
import { MAX_REVIEW_PHOTOS } from "@/modules/reviews/rules";
import { refreshSummary, submitReview } from "@/modules/reviews/service";

// A multipart form: the rating, the words and up to three photos. Who the shopper is,
// and whether the line was delivered and is theirs, is decided here and never read from the form.
export async function POST(request: Request) {
  const customerId = await getShopperId();
  if (!customerId) return NextResponse.json({ kind: "signin" }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ kind: "invalid", errors: {} }, { status: 400 });
  }
  const raw = { orderItemId: form.get("orderItemId"), rating: Number(form.get("rating")), body: form.get("body") ?? "" };
  const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > MAX_REVIEW_PHOTOS) return NextResponse.json({ kind: "invalid", errors: { photos: "many" } }, { status: 400 });

  // Photos are checked first and stored only when all are good, so a bad file leaves nothing behind.
  const checks = [];
  for (const file of files) {
    const check = await checkPhoto(file);
    if (!check.ok) return NextResponse.json({ kind: "invalid", errors: { photos: check.error } }, { status: 400 });
    checks.push(check);
  }
  const stored: PhotoMeta[] = [];
  try {
    for (const check of checks) stored.push(await storePhoto(customerId, check));
  } catch {
    // Nothing is kept; the form stays as typed on screen and can be sent again.
    await discardPhotos(stored);
    return NextResponse.json({ kind: "upload_failed" }, { status: 502 });
  }

  let outcome;
  try {
    outcome = await submitReview(customerId, raw, stored.map((s) => s.objectKey));
  } catch {
    await discardPhotos(stored);
    return NextResponse.json({ kind: "error" }, { status: 500 });
  }
  // Photos are kept only with a review that was really created.
  if (outcome.kind !== "created") await discardPhotos(stored);
  if (outcome.kind === "created") {
    revalidatePath(`/products/${outcome.slug}`, "layout");
    revalidatePath("/account/orders", "layout");
    // The summary is regenerated after the reply, so the shopper never waits on the model.
    after(() => refreshSummary(outcome.productId).then(() => revalidatePath(`/products/${outcome.slug}`, "layout")));
  }
  const status = outcome.kind === "created" || outcome.kind === "existing" ? 200 : outcome.kind === "invalid" ? 400 : 409;
  return NextResponse.json(outcome, { status });
}
