import "server-only";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { MASTER_BUCKET } from "@/modules/media/image-config";
import { createSupabaseStorage } from "@/modules/media/storage";
import { MAX_REVIEW_PHOTO_BYTES } from "./rules";
import { sniffImage } from "@/modules/returns/rules";

export type PhotoMeta = { objectKey: string };
export type PhotoCheck = { ok: true; bytes: Buffer; mimeType: string } | { ok: false; error: "type" | "size" | "empty" };

/** A review photo: a real JPEG, PNG or WebP of at most 3 MB, judged by its bytes and not its name. */
export async function checkPhoto(file: File): Promise<PhotoCheck> {
  if (file.size === 0) return { ok: false, error: "empty" };
  if (file.size > MAX_REVIEW_PHOTO_BYTES) return { ok: false, error: "size" };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mimeType = sniffImage(bytes);
  return mimeType ? { ok: true, bytes, mimeType } : { ok: false, error: "type" };
}

const EXTENSION = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/** Puts the photo in the private bucket under the shopper's own folder. It is only ever shown through the server. */
export async function storePhoto(customerId: string, check: Extract<PhotoCheck, { ok: true }>): Promise<PhotoMeta> {
  const objectKey = `reviews/${customerId}/${randomUUID()}.${EXTENSION[check.mimeType as keyof typeof EXTENSION]}`;
  await createSupabaseStorage().upload("masters", objectKey, check.bytes, check.mimeType);
  return { objectKey };
}

export async function discardPhotos(metas: PhotoMeta[]): Promise<void> {
  if (metas.length > 0) await createSupabaseStorage().remove("masters", metas.map((m) => m.objectKey)).catch(() => undefined);
}

/** A short-lived address for one private photo. The route that hands it out checks the review is public first. */
export async function signedPhotoUrl(objectKey: string): Promise<string | null> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.storage.from(MASTER_BUCKET).createSignedUrl(objectKey, 120);
  return error ? null : data.signedUrl;
}
