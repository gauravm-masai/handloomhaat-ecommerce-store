"use client";

import { useState } from "react";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { Icon } from "@/components/ui/Icon";
import { PORTFOLIO_LIMIT, type PhotoDraft } from "@/modules/artisans/profile-rules";
import type { Photo, PhotoResult } from "@/modules/artisans/profile";
import { MAX_UPLOAD_BYTES } from "@/modules/catalog/staff/editor-rules";
import { control, textButton } from "../ui";

const move = "flex size-11 items-center justify-center rounded-control border border-field-border hover:bg-sage disabled:opacity-40";

const UPLOAD_PROBLEMS: Record<string, string> = {
  duplicate: "This photo is already in the portfolio.",
  full: `A portfolio holds ${PORTFOLIO_LIMIT} photos. Remove one and save first.`,
  denied: "You no longer have permission to add photos.",
  missing: "This maker profile no longer exists.",
  conflict: "Someone else changed this profile. Choose what to keep above, then add the photo again.",
  server: "The upload failed. Your other photos are unchanged.",
};

async function send(weaverId: string, version: number, file: File): Promise<PhotoResult | { ok: false; problem: "server" | "denied" }> {
  const body = new FormData();
  body.set("weaverId", weaverId);
  body.set("version", String(version));
  body.set("photo", file);
  try {
    return await (await fetch("/api/internal/artisans/images", { method: "POST", body })).json();
  } catch {
    return { ok: false, problem: "server" };
  }
}

type Props = {
  weaverId: string;
  version: number;
  /** The saved photos, for their pictures. */
  saved: Photo[];
  photos: PhotoDraft[];
  disabled: boolean;
  onChange: (photos: PhotoDraft[]) => void;
  onRemove: (id: string) => void;
  onUploaded: (photo: Photo, version: number) => void;
  onConflict: () => Promise<void>;
  onBusy: (busy: boolean) => void;
};

export function PortfolioPhotos({ weaverId, version, saved, photos, disabled, onChange, onRemove, onUploaded, onConflict, onBusy }: Props) {
  const [status, setStatus] = useState("");
  const [failures, setFailures] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // One at a time: each upload moves the profile to a new version.
  const upload = async (files: File[]) => {
    setBusy(true);
    onBusy(true);
    setFailures([]);
    const failed: string[] = [];
    let at = version;
    for (const [i, file] of files.entries()) {
      setStatus(`Uploading ${file.name} (${i + 1} of ${files.length})…`);
      if (file.size > MAX_UPLOAD_BYTES) {
        failed.push(`${file.name}: The photo must be 4 MB or smaller.`);
        continue;
      }
      const result = await send(weaverId, at, file);
      if (result.ok) {
        at = result.version;
        onUploaded(result.photo, result.version);
        continue;
      }
      failed.push(`${file.name}: ${("message" in result && result.message) || UPLOAD_PROBLEMS[result.problem] || UPLOAD_PROBLEMS.server}`);
      if (result.problem === "conflict") {
        await onConflict();
        break;
      }
    }
    setFailures(failed);
    setStatus("");
    setBusy(false);
    onBusy(false);
  };

  const shift = (index: number, by: number) => {
    const next = [...photos];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };
  const word = (id: string, change: Partial<PhotoDraft>) => onChange(photos.map((p) => (p.id === id ? { ...p, ...change } : p)));

  return (
    <div className="flex flex-col gap-4">
      <p className="type-label text-muted">
        The first photo leads the public profile. JPEG, PNG or WebP, at least 640×800 pixels and at most 4 MB. A new photo is saved as soon as it uploads; other changes wait for Save.
      </p>
      <label className="type-label flex flex-col gap-1 font-semibold">
        Add photos
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={busy || disabled}
          className={`${control} max-w-md py-2 font-normal`}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) void upload(files);
          }}
        />
      </label>
      <p role="status" className="type-label text-peacock">
        {status}
      </p>
      {failures.length ? (
        <ul role="alert" className="type-label flex flex-col gap-1 text-error">
          {failures.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      ) : null}
      {photos.length === 0 ? <p className="type-body text-muted">No portfolio photos yet.</p> : null}
      <ol className="flex flex-col gap-4">
        {photos.map((photo, i) => {
          const picture = saved.find((p) => p.id === photo.id)?.picture;
          return (
            <li key={photo.id} className="flex flex-wrap gap-4 rounded-control border border-parchment p-3">
              <span className="relative block h-44 w-35 shrink-0 overflow-hidden rounded-control bg-sage">
                {picture ? <CatalogImage src={picture.url} srcSet={picture.srcSet} alt={photo.altText} fill sizes="140px" className="object-cover" /> : null}
              </span>
              <div className="flex min-w-60 flex-1 flex-col justify-center gap-3">
                <label className="type-label flex flex-col gap-1 font-semibold">
                  Description of photo {i + 1}
                  <input value={photo.altText} maxLength={300} onChange={(e) => word(photo.id, { altText: e.target.value })} className={`${control} font-normal`} />
                </label>
                <label className="type-label flex flex-col gap-1 font-semibold">
                  Caption of photo {i + 1}
                  <input value={photo.caption} maxLength={300} onChange={(e) => word(photo.id, { caption: e.target.value })} className={`${control} font-normal`} />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  {i === 0 ? <span className="type-label font-semibold text-peacock">✓ First photo</span> : null}
                  <button type="button" className={move} disabled={i === 0 || disabled} aria-label={`Move photo ${i + 1} up`} onClick={() => shift(i, -1)}>
                    <Icon name="up" />
                  </button>
                  <button type="button" className={move} disabled={i === photos.length - 1 || disabled} aria-label={`Move photo ${i + 1} down`} onClick={() => shift(i, 1)}>
                    <Icon name="chevron" />
                  </button>
                  <button type="button" className={textButton} disabled={disabled} aria-label={`Remove photo ${i + 1}`} onClick={() => onRemove(photo.id)}>
                    Remove
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
