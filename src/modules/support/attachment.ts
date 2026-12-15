import "server-only";
import { randomUUID } from "node:crypto";
import { MAX_ATTACHMENT_BYTES, sniffAttachment } from "./rules";
import { putSupportFile, removeSupportFiles } from "./storage";

export type AttachmentMeta = { objectKey: string; fileName: string; mimeType: string; sizeBytes: number };
export type AttachmentCheck = { ok: true; bytes: Buffer; mimeType: string } | { ok: false; error: "type" | "size" | "empty" };

/** A photo or PDF of at most 3 MB, judged by its bytes and not its name. */
export async function checkAttachment(file: File): Promise<AttachmentCheck> {
  if (file.size === 0) return { ok: false, error: "empty" };
  if (file.size > MAX_ATTACHMENT_BYTES) return { ok: false, error: "size" };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mimeType = sniffAttachment(bytes);
  return mimeType ? { ok: true, bytes, mimeType } : { ok: false, error: "type" };
}

const EXTENSION = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" } as const;

/** Puts the file in the private support bucket under the shopper's own folder. It is never public. */
export async function storeAttachment(customerId: string, file: File, check: Extract<AttachmentCheck, { ok: true }>): Promise<AttachmentMeta> {
  const objectKey = `support/${customerId}/${randomUUID()}.${EXTENSION[check.mimeType as keyof typeof EXTENSION]}`;
  await putSupportFile(objectKey, check.bytes, check.mimeType);
  return { objectKey, fileName: file.name.slice(0, 120), mimeType: check.mimeType, sizeBytes: check.bytes.length };
}

export async function discardAttachment(meta: AttachmentMeta): Promise<void> {
  await removeSupportFiles([meta.objectKey]).catch(() => undefined);
}
