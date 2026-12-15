"use client";

import { useRef, useState } from "react";

/**
 * A review's photos as buttons that open one in a labelled dialog. Focus goes back to the
 * photo that was opened, and Escape closes it. The pictures come through our own route,
 * which checks the review is public before it hands out the file.
 */
export function ReviewPhotos({ photos, body, copy }: { photos: { id: string; url: string }[]; body: string; copy: { open: string; title: string; close: string; alt: string } }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState<string | null>(null);
  if (photos.length === 0) return null;
  return (
    <>
      <ul className="mt-2 flex flex-wrap gap-2">
        {photos.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              aria-label={copy.open}
              onClick={() => {
                setShown(p.url);
                dialog.current?.showModal();
              }}
              className="block size-24 overflow-hidden rounded-control border border-field-border"
            >
              {/* A private picture handed out by our own route, so the image optimiser is not used. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} aria-labelledby="review-photo-title" onClose={() => setShown(null)} className="m-auto w-[min(40rem,94vw)] rounded-panel bg-ivory p-6 text-ink backdrop:bg-peacock/60">
        <div className="flex items-start justify-between gap-4">
          <h2 id="review-photo-title" className="type-section text-peacock">
            {copy.title}
          </h2>
          <button type="button" onClick={() => dialog.current?.close()} className="type-body min-h-11 text-peacock underline underline-offset-4">
            {copy.close}
          </button>
        </div>
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt={copy.alt} className="mt-3 max-h-[60vh] w-full object-contain" />
        ) : null}
        <p className="type-body mt-3">{body}</p>
      </dialog>
    </>
  );
}
