"use client";

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { Translate } from "@/lib/translate";

export type GalleryImage = {
  url: string;
  alt: string;
  srcSet?: string;
  /** The large and the zoom sizes, for the full-screen view. */
  fullUrl?: string | null;
  zoomUrl?: string | null;
  /** What the picture shows ("Front", "Fabric detail"), written under its thumbnail. */
  label?: string;
};

// Zoom never goes beyond what the picture can show sharply, and never beyond this.
const MAX_ZOOM = 3;
const MIN_USEFUL_ZOOM = 1.25;

/**
 * Photographs in a 4:5 frame that always shows the whole picture. Thumbnails
 * sit beside it on wide screens and below it on phones. The main picture opens
 * a full-screen view with arrow keys, Escape and zoom. The first picture loads
 * first; the others load when they are chosen.
 */
export function Gallery({ images, t }: { images: GalleryImage[]; t: Translate }) {
  const [index, setIndex] = useState(0);
  const [full, setFull] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const total = images.length;

  if (total === 0) {
    return (
      <div className="flex aspect-[4/5] items-center justify-center rounded-panel bg-sage p-6 text-center">
        <p className="type-body text-muted">{t("gallery.missing")}</p>
      </div>
    );
  }

  const go = (to: number) => setIndex((to + total) % total);
  const arrows = (event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    go(index + (event.key === "ArrowRight" ? 1 : -1));
  };
  const current = images[index];

  return (
    <div role="group" aria-label={t("gallery.label")} onKeyDown={arrows} className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-24 lg:flex-row-reverse lg:items-start">
      <div className="min-w-0 flex-1">
        <button
          ref={opener}
          type="button"
          onClick={() => setFull(true)}
          aria-label={`${t("gallery.open")}, ${t("gallery.counter", { n: index + 1, total })}`}
          className="relative block aspect-[4/5] w-full overflow-hidden rounded-panel bg-sage"
        >
          <Image src={current.url} srcSet={current.srcSet} alt={current.alt} fill priority={index === 0} sizes="(min-width: 1024px) 40vw, 94vw" className="object-contain" />
          <span className="type-label absolute bottom-3 right-3 rounded-control bg-ivory px-2 py-1 text-ink">{t("gallery.counter", { n: index + 1, total })}</span>
        </button>
        <p className="type-label mt-2 text-muted">{t("gallery.note")}</p>
      </div>
      {total > 1 ? (
        <ul aria-label={t("gallery.thumbs")} className="flex gap-2 overflow-x-auto lg:w-20 lg:shrink-0 lg:flex-col lg:overflow-visible">
          {images.map((image, i) => (
            <li key={image.url} className="w-16 shrink-0 lg:w-full">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-pressed={i === index}
                aria-label={image.label ? `${image.label}. ${t("gallery.show", { n: i + 1, total })}` : t("gallery.show", { n: i + 1, total })}
                className={cn("relative block aspect-[4/5] w-full overflow-hidden rounded-control border-2 bg-sage", i === index ? "border-peacock" : "border-transparent")}
              >
                <Image src={image.url} srcSet={image.srcSet} alt="" fill sizes="5rem" loading="lazy" className="object-contain" />
              </button>
              {image.label ? (
                <span aria-hidden="true" className={cn("type-label mt-1 block text-center leading-tight", i === index ? "font-semibold text-peacock" : "text-muted")}>
                  {image.label}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {full ? (
        <FullScreen
          images={images}
          index={index}
          onIndex={go}
          onClose={() => {
            setFull(false);
            opener.current?.focus();
          }}
          t={t}
        />
      ) : null}
    </div>
  );
}

function FullScreen({ images, index, onIndex, onClose, t }: { images: GalleryImage[]; index: number; onIndex: (i: number) => void; onClose: () => void; t: Translate }) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const [zoomed, setZoomed] = useState(false);
  // How wide the whole picture shows in the frame, and how many pixels the large file really has.
  const [fit, setFit] = useState(0);
  const [natural, setNatural] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const image = images[index];
  const shown = zoomed ? (image?.zoomUrl ?? image?.fullUrl ?? image?.url ?? "") : (image?.fullUrl ?? image?.url ?? "");
  // Zoom goes as far as the file's own pixels allow. Zero until the picture has loaded.
  const ratio = fit > 0 && natural > 0 ? natural / fit : 0;
  const scale = Math.min(MAX_ZOOM, ratio);
  const canZoom = scale >= MIN_USEFUL_ZOOM;

  // Opens as soon as it is built; the browser traps focus and Escape closes it.
  const mount = (node: HTMLDialogElement | null) => {
    dialog.current = node;
    if (node && !node.open) node.showModal();
  };

  const keys = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      setZoomed(false);
      onIndex(index + (event.key === "ArrowRight" ? 1 : -1));
    }
  };

  const move = (by: number) => {
    setZoomed(false);
    onIndex(index + by);
  };

  return (
    <dialog
      ref={mount}
      aria-label={t("gallery.label")}
      onClose={onClose}
      onKeyDown={keys}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-ivory p-0 text-ink backdrop:bg-peacock"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 p-3">
          <p className="type-label text-muted">{t("gallery.counter", { n: index + 1, total: images.length })}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!canZoom}
              onClick={() => setZoomed((z) => !z)}
              aria-pressed={zoomed}
              className="type-body min-h-11 rounded-control border border-peacock px-4 font-semibold text-peacock disabled:opacity-60"
            >
              {zoomed ? t("gallery.unzoom") : t("gallery.zoom")}
            </button>
            <button type="button" onClick={() => dialog.current?.close()} className="type-body min-h-11 rounded-control border border-peacock bg-peacock px-4 font-semibold text-ivory">
              {t("gallery.close")}
            </button>
          </div>
        </div>
        <div ref={frame} className={cn("relative min-h-0 flex-1", zoomed ? "overflow-auto" : "overflow-hidden")}>
          <div className={cn("relative", zoomed ? "mx-auto" : "h-full w-full")} style={zoomed ? { width: `${scale * fit}px`, aspectRatio: "4 / 5" } : undefined}>
            {/* The approved 1920 × 2400 picture, both to look at and to zoom into. */}
            <Image
              key={shown}
              src={shown}
              alt={image.alt}
              fill
              unoptimized
              sizes="100vw"
              className="object-contain"
              onLoad={(e) => {
                setNatural(e.currentTarget.naturalWidth);
                // Measured only while the whole picture shows: the picture is contained, so its width is limited by the frame's width or its height.
                const box = frame.current;
                if (box && !zoomed) setFit(Math.max(1, Math.min(box.clientWidth, (box.clientHeight * 4) / 5)));
              }}
            />
          </div>
        </div>
        {images.length > 1 ? (
          <div className="flex justify-between gap-3 p-3">
            <button type="button" onClick={() => move(-1)} aria-label={t("gallery.previous")} className="flex size-11 items-center justify-center rounded-control border border-peacock text-peacock">
              <Icon name="prev" />
            </button>
            <button type="button" onClick={() => move(1)} aria-label={t("gallery.next")} className="flex size-11 items-center justify-center rounded-control border border-peacock text-peacock">
              <Icon name="next" />
            </button>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
