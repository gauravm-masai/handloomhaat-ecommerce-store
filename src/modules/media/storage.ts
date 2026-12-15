// The two Supabase Storage buckets, used only by server-side code (import
// commands and manager uploads) with the secret key. Never import this from a
// page or a client component. The browser only ever reads public file URLs.

import { createClient } from "@supabase/supabase-js";
import { MASTER_BUCKET, PUBLIC_BUCKET } from "./image-config";
import { retryTransient } from "./retry";

export class StorageError extends Error {}

export type Bucket = "public" | "masters";

export type StoredObject = { key: string; size: number };

export interface MediaStorage {
  /** The objects directly inside a folder (not its sub-folders). */
  list(bucket: Bucket, folder: string): Promise<StoredObject[]>;
  /** The names of the sub-folders directly inside a folder ("" is the bucket root). */
  folders(bucket: Bucket, folder: string): Promise<string[]>;
  /** Every object under a prefix, however deep. */
  walk(bucket: Bucket, prefix: string): Promise<StoredObject[]>;
  upload(bucket: Bucket, key: string, bytes: Buffer, contentType: string): Promise<void>;
  remove(bucket: Bucket, keys: string[]): Promise<void>;
  /** Creates the private masters bucket if it is missing. Never touches the public bucket. */
  ensureMasterBucket(): Promise<"created" | "exists">;
  bucketNames(): Promise<{ name: string; public: boolean }[]>;
}

const bucketName = (bucket: Bucket) => (bucket === "public" ? PUBLIC_BUCKET : MASTER_BUCKET);

/** A dropped connection or a busy server, not a refusal such as a bad key or a missing bucket. */
const isTransient = (error: { name?: string; status?: number; statusCode?: string | number }) => {
  const status = Number(error.status ?? error.statusCode);
  return error.name === "StorageUnknownError" || status === 408 || status === 429 || status >= 500;
};

const transient = (error: unknown) => typeof error === "object" && error !== null && isTransient(error);

export function createSupabaseStorage(): MediaStorage {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) throw new StorageError("SUPABASE_URL and SUPABASE_SECRET_KEY must be set");

  const client = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const from = (bucket: Bucket) => client.storage.from(bucketName(bucket));

  async function page(bucket: Bucket, folder: string, offset: number) {
    const result = await retryTransient(
      async () => {
        const attempt = await from(bucket).list(folder, { limit: 1000, offset });
        if (attempt.error && isTransient(attempt.error)) throw attempt.error;
        return attempt;
      },
      transient,
    ).catch((error: unknown) => ({ data: null, error: error as { message: string } }));
    if (result.error) throw new StorageError(`could not list ${bucket}:${folder}: ${result.error.message}`);
    return result.data ?? [];
  }

  async function listAll(bucket: Bucket, folder: string) {
    const all: Awaited<ReturnType<typeof page>> = [];
    for (let offset = 0; ; offset += 1000) {
      const batch = await page(bucket, folder, offset);
      all.push(...batch);
      if (batch.length < 1000) return all;
    }
  }

  const sizeOf = (metadata: unknown): number => {
    const size = (metadata as { size?: unknown } | null)?.size;
    return typeof size === "number" ? size : 0;
  };

  return {
    async list(bucket, folder) {
      const items = await listAll(bucket, folder);
      return items.filter((item) => item.id !== null).map((item) => ({ key: `${folder}/${item.name}`, size: sizeOf(item.metadata) }));
    },

    async folders(bucket, folder) {
      const items = await listAll(bucket, folder);
      return items.filter((item) => item.id === null).map((item) => item.name);
    },

    async walk(bucket, prefix) {
      const found: StoredObject[] = [];
      const queue = [prefix];
      while (queue.length) {
        const folder = queue.pop() as string;
        for (const item of await listAll(bucket, folder)) {
          const key = folder ? `${folder}/${item.name}` : item.name;
          if (item.id === null) queue.push(key);
          else found.push({ key, size: sizeOf(item.metadata) });
        }
      }
      return found;
    },

    async upload(bucket, key, bytes, contentType) {
      // Upsert: the same key is overwritten on a re-run, with a short cache time.
      const result = await retryTransient(
        async () => {
          const attempt = await from(bucket).upload(key, bytes, { contentType, upsert: true, cacheControl: "3600" });
          if (attempt.error && isTransient(attempt.error)) throw attempt.error;
          return attempt;
        },
        transient,
      ).catch((error: unknown) => ({ error: error as { message: string } }));
      if (result.error) throw new StorageError(`could not upload ${bucket}:${key}: ${result.error.message}`);
    },

    async remove(bucket, keys) {
      for (let at = 0; at < keys.length; at += 100) {
        const { error } = await from(bucket).remove(keys.slice(at, at + 100));
        if (error) throw new StorageError(`could not remove files from ${bucket}: ${error.message}`);
      }
    },

    async bucketNames() {
      const { data, error } = await client.storage.listBuckets();
      if (error) throw new StorageError(`could not list buckets: ${error.message}`);
      return (data ?? []).map((b) => ({ name: b.name, public: b.public }));
    },

    async ensureMasterBucket() {
      const buckets = await this.bucketNames();
      if (buckets.some((b) => b.name === MASTER_BUCKET)) return "exists";
      const { error } = await client.storage.createBucket(MASTER_BUCKET, {
        public: false,
        fileSizeLimit: 10 * 1024 * 1024,
        allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
      });
      if (error) throw new StorageError(`could not create the masters bucket: ${error.message}`);
      return "created";
    },
  };
}
