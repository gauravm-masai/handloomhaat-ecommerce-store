"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { Icon } from "@/components/ui/Icon";
import type { EditorImage, UploadResult } from "@/modules/catalog/staff/editor";
import { MAX_UPLOAD_BYTES } from "@/modules/catalog/staff/editor-rules";
import { control, textButton } from "../ui";

const move = "flex size-11 items-center justify-center rounded-control border border-field-border hover:bg-sage disabled:opacity-40";

const UPLOAD_PROBLEMS: Record<string, string> = {
  conflict: "Someone else changed this product. Reload the page before adding photos.",
  duplicate: "This photo is already on the product.",
  denied: "You no longer have permission to add photos.",
  missing: "This product no longer exists.",
  server: "The upload failed. Your other photos are unchanged.",
};

type Upload = { key: string; file: File; progress: number; problem: string };

/** XMLHttpRequest, because it reports how much of the file has been sent. */
function send(productId: string, version: number, file: File, onProgress: (percent: number) => void) {
  return new Promise<UploadResult | { ok: false; problem: "server" }>((resolve) => {
    const request = new XMLHttpRequest();
    const body = new FormData();
    body.set("productId", productId);
    body.set("version", String(version));
    body.set("photo", file);
    request.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    request.onload = () => {
      try {
        resolve(JSON.parse(request.responseText));
      } catch {
        resolve({ ok: false, problem: "server" });
      }
    };
    request.onerror = () => resolve({ ok: false, problem: "server" });
    request.open("POST", "/api/internal/catalog/images");
    request.send(body);
  });
}

type Props = {
  productId: string | null;
  version: number;
  images: EditorImage[];
  coverId: string | null;
  canEdit: boolean;
  onChange: (images: EditorImage[]) => void;
  onCover: (id: string) => void;
  onUploaded: (image: EditorImage, version: number) => void;
};

export function ProductImages({ productId, version, images, coverId, canEdit, onChange, onCover, onUploaded }: Props) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState("");

  const patch = (key: string, change: Partial<Upload>) => setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...change } : u)));

  // One at a time: each upload moves the product to a new version.
  const run = async (queue: Upload[]) => {
    if (!productId) return;
    setBusy(true);
    let at = version;
    for (const upload of queue) {
      patch(upload.key, { problem: "", progress: 0 });
      if (upload.file.size > MAX_UPLOAD_BYTES) {
        patch(upload.key, { problem: "The photo must be 4 MB or smaller." });
        continue;
      }
      const result = await send(productId, at, upload.file, (progress) => patch(upload.key, { progress }));
      if (result.ok) {
        at = result.version;
        onUploaded(result.image, result.version);
        setUploads((list) => list.filter((u) => u.key !== upload.key));
      } else {
        patch(upload.key, { problem: ("message" in result && result.message) || UPLOAD_PROBLEMS[result.problem] || UPLOAD_PROBLEMS.server });
      }
    }
    setBusy(false);
  };

  const pick = (files: FileList | null) => {
    const queue = [...(files ?? [])].map((file) => ({ key: crypto.randomUUID(), file, progress: 0, problem: "" }));
    setUploads((list) => [...list, ...queue]);
    void run(queue);
  };
  const shift = (index: number, by: number) => {
    const next = [...images];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };
  const shownCover = coverId && images.some((i) => i.id === coverId) ? coverId : images[0]?.id;

  if (!productId) return <p className="type-body text-muted">Save the draft to add photos.</p>;

  return (
    <div className="flex flex-col gap-4">
      <p className="type-label text-muted">
        The cover is shown in listings; the gallery keeps the order below. JPEG, PNG or WebP, at least 640×800 pixels and at most 4 MB. A new photo is saved as soon as it uploads.
      </p>
      {canEdit ? (
        <label className="type-label flex flex-col gap-1 font-semibold">
          Add photos
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={busy}
            className={`${control} max-w-md py-2 font-normal`}
            onChange={(e) => {
              pick(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      ) : null}

      <ul aria-live="polite" className="flex flex-col gap-2">
        {uploads.map((u) => (
          <li key={u.key} className="type-label flex flex-wrap items-center gap-3 rounded-control border border-parchment p-3">
            <span className="min-w-0 flex-1 break-all">{u.file.name}</span>
            {u.problem ? (
              <>
                <span className="text-error">{u.problem}</span>
                <button type="button" className={textButton} disabled={busy} onClick={() => void run([u])}>
                  Retry
                </button>
                <button type="button" className={textButton} onClick={() => setUploads((list) => list.filter((x) => x.key !== u.key))}>
                  Dismiss
                </button>
              </>
            ) : (
              <progress aria-label={`Uploading ${u.file.name}`} max={100} value={u.progress} />
            )}
          </li>
        ))}
      </ul>

      <p role="status" className="sr-only">
        {removed}
      </p>
      {images.length === 0 ? <p className="type-body text-muted">No photos yet.</p> : null}
      <ol className="flex flex-col gap-4">
        {images.map((image, i) => (
          <li key={image.id} className="flex flex-wrap gap-4 rounded-control border border-parchment p-3">
            <span className="relative block h-44 w-35 shrink-0 overflow-hidden rounded-control bg-sage">
              {image.picture ? <CatalogImage src={image.picture.url} srcSet={image.picture.srcSet} alt={image.altText} fill sizes="140px" className="object-cover" /> : null}
            </span>
            <div className="flex min-w-60 flex-1 flex-col justify-center gap-3">
              <label className="type-label flex flex-col gap-1 font-semibold">
                Description of photo {i + 1}
                <input
                  value={image.altText}
                  maxLength={200}
                  disabled={!canEdit}
                  onChange={(e) => onChange(images.map((x) => (x.id === image.id ? { ...x, altText: e.target.value } : x)))}
                  className={`${control} font-normal`}
                />
              </label>
              {canEdit ? (
                <div className="flex flex-wrap items-center gap-3">
                  {image.id === shownCover ? (
                    <span className="type-label font-semibold text-peacock">✓ Cover</span>
                  ) : (
                    <Button variant="secondary" onClick={() => onCover(image.id)} aria-label={`Set photo ${i + 1} as cover`}>
                      Set cover
                    </Button>
                  )}
                  <button type="button" className={move} disabled={i === 0} aria-label={`Move photo ${i + 1} up`} onClick={() => shift(i, -1)}>
                    <Icon name="up" />
                  </button>
                  <button type="button" className={move} disabled={i === images.length - 1} aria-label={`Move photo ${i + 1} down`} onClick={() => shift(i, 1)}>
                    <Icon name="chevron" />
                  </button>
                  <button
                    type="button"
                    className={textButton}
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => {
                      onChange(images.filter((x) => x.id !== image.id));
                      setRemoved(`Photo ${i + 1} removed. Save to keep the change.`);
                    }}
                  >
                    Remove
                  </button>
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
