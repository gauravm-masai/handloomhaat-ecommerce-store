import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getShopperId } from "@/lib/session";
import { productsFor } from "@/modules/catalog/visibility";
import { isMember } from "@/modules/loyalty/membership";
import { signedPhotoUrl } from "@/modules/reviews/photos";

/**
 * A review photo is private storage, so it is handed out only here: when the photo
 * is not hidden, its review is published and its product is one this visitor may
 * see. The reply is a short-lived signed address for the file.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new NextResponse(null, { status: 404 });
  const customerId = await getShopperId();
  const member = customerId ? await isMember(customerId) : false;
  const photo = await getDb().reviewPhoto.findFirst({
    where: { id, hidden: false, review: { visible: true, product: productsFor(member) } },
    select: { objectKey: true },
  });
  const url = photo ? await signedPhotoUrl(photo.objectKey) : null;
  if (!url) return new NextResponse(null, { status: 404 });
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, max-age=60" } });
}
