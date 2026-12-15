// The public "handloomhaat-catalog" bucket in Supabase Storage. Used only by the owner's
// import command, with the server-side secret key. Never import this from a
// page or a client component.

import { createClient } from "@supabase/supabase-js";
import { UserError } from "./errors";
import { retryTransient } from "./retry";

export const CATALOG_BUCKET = "handloomhaat-catalog";

export interface CatalogStorage {
  /** Full object keys currently under a folder such as "products/HH-SAR-001". */
  list(folder: string): Promise<string[]>;
  upload(key: string, bytes: Buffer, contentType: string): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

/** A dropped connection or a busy server, not a refusal such as a bad key or a missing bucket. */
const isTransient = (error: { name?: string; status?: number; statusCode?: string | number }) => {
  const status = Number(error.status ?? error.statusCode);
  return error.name === "StorageUnknownError" || status === 408 || status === 429 || status >= 500;
};

export function createSupabaseStorage(): CatalogStorage {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) throw new UserError("SUPABASE_URL and SUPABASE_SECRET_KEY must be set");

  const bucket = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).storage.from(CATALOG_BUCKET);

  return {
    async list(folder) {
      const result = await retryTransient(
        async () => {
          const attempt = await bucket.list(folder, { limit: 1000 });
          if (attempt.error && isTransient(attempt.error)) throw attempt.error;
          return attempt;
        },
        (error) => typeof error === "object" && error !== null && isTransient(error),
      ).catch((error: unknown) => ({ data: null, error: error as { message: string } }));
      if (result.error) throw new UserError(`could not list ${folder}: ${result.error.message}`);
      return (result.data ?? []).map((object) => `${folder}/${object.name}`);
    },

    async upload(key, bytes, contentType) {
      // The same key is overwritten on a re-run. A short cache time means a
      // replaced picture shows up within the hour.
      const result = await retryTransient(
        async () => {
          const attempt = await bucket.upload(key, bytes, {
            contentType,
            upsert: true,
            cacheControl: "3600",
          });
          // Throw so a passing failure is retried; the last one is reported below.
          if (attempt.error && isTransient(attempt.error)) throw attempt.error;
          return attempt;
        },
        (error) => typeof error === "object" && error !== null && isTransient(error),
      ).catch((error: unknown) => ({ error: error as { message: string } }));
      if (result.error) throw new UserError(`could not upload ${key}: ${result.error.message}`);
    },

    async remove(keys) {
      if (keys.length === 0) return;
      const { error } = await bucket.remove(keys);
      if (error) throw new UserError(`could not remove uploaded files: ${error.message}`);
    },
  };
}
