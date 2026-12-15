import "server-only";
import { createClient } from "@supabase/supabase-js";
import { MAX_ATTACHMENT_BYTES } from "./rules";

/** The private bucket for files sent to support. It accepts photos and PDFs only, 3 MB at most, and is never public. */
export const SUPPORT_BUCKET = "handloomhaat-support";

let ready: Promise<void> | undefined;

function client() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Creates the bucket the first time it is needed. An existing bucket is left exactly as it is. */
function ensureBucket(): Promise<void> {
  ready ??= (async () => {
    const supabase = client();
    const { error } = await supabase.storage.createBucket(SUPPORT_BUCKET, {
      public: false,
      fileSizeLimit: MAX_ATTACHMENT_BYTES,
      allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
    });
    if (error && !/already exists|duplicate/i.test(error.message)) throw new Error(error.message);
  })().catch((error) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

export async function putSupportFile(key: string, bytes: Buffer, contentType: string): Promise<void> {
  await ensureBucket();
  const { error } = await client().storage.from(SUPPORT_BUCKET).upload(key, bytes, { contentType, upsert: false });
  if (error) throw new Error(error.message);
}

export async function removeSupportFiles(keys: string[]): Promise<void> {
  if (keys.length > 0) await client().storage.from(SUPPORT_BUCKET).remove(keys);
}
