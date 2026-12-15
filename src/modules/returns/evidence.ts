import "server-only";
import { randomUUID } from "node:crypto";
import { createSupabaseStorage } from "@/modules/media/storage";
import { MAX_EVIDENCE_BYTES, sniffImage } from "./rules";
import type { EvidenceMeta } from "./service";

export type EvidenceCheck = { ok: true; bytes: Buffer; mimeType: string } | { ok: false; error: "type" | "size" | "empty" };

/** A photo sent with a request: a real JPEG, PNG or WebP of at most 3 MB, judged by its bytes, not its name. */
export async function checkEvidence(file: File): Promise<EvidenceCheck> {
  if (file.size === 0) return { ok: false, error: "empty" };
  if (file.size > MAX_EVIDENCE_BYTES) return { ok: false, error: "size" };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mimeType = sniffImage(bytes);
  return mimeType ? { ok: true, bytes, mimeType } : { ok: false, error: "type" };
}

const EXTENSION = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/** Puts the photo in the private bucket under the shopper's own folder. It is never public. */
export async function storeEvidence(customerId: string, file: File, check: Extract<EvidenceCheck, { ok: true }>): Promise<EvidenceMeta> {
  const objectKey = `returns/${customerId}/${randomUUID()}.${EXTENSION[check.mimeType as keyof typeof EXTENSION]}`;
  await createSupabaseStorage().upload("masters", objectKey, check.bytes, check.mimeType);
  return { objectKey, fileName: file.name.slice(0, 120), mimeType: check.mimeType, sizeBytes: check.bytes.length };
}

export async function discardEvidence(meta: EvidenceMeta): Promise<void> {
  await createSupabaseStorage().remove("masters", [meta.objectKey]).catch(() => undefined);
}
