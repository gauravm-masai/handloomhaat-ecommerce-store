"use client";

import { useEffect, useRef, useState } from "react";
import { tintPixels, shadeRgb } from "@/modules/cart/tint";
import type { Translate } from "@/lib/translate";

const MAX_WIDTH = 900;

/**
 * Give it `key={src}`: a new picture starts from a clean state.
 * The photograph in a sticky 4:5 frame. A chosen shade is shown as an approximate
 * tint drawn in this browser; the picture is never uploaded or saved. If the browser
 * will not let the photo be read, the plain photograph stays and says so.
 */
export function Preview({ src, alt, shade, t, original, ai }: { src: string; alt: string; shade: string; t: Translate; original: string; ai: string | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pixels, setPixels] = useState<ImageData | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const tinted = shadeRgb(shade) !== null;

  // Load the photograph once per picture. Only the newest load is used.
  useEffect(() => {
    let current = true;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      if (!current || !canvas.current) return;
      const scale = Math.min(1, MAX_WIDTH / image.naturalWidth);
      const el = canvas.current;
      el.width = Math.round(image.naturalWidth * scale);
      el.height = Math.round(image.naturalHeight * scale);
      const context = el.getContext("2d");
      if (!context) return setBlocked(true);
      context.drawImage(image, 0, 0, el.width, el.height);
      try {
        setPixels(context.getImageData(0, 0, el.width, el.height));
      } catch {
        setBlocked(true);
      }
    };
    image.onerror = () => current && setBlocked(true);
    image.src = src;
    return () => {
      current = false;
    };
  }, [src]);

  // Draw the original or the tinted copy whenever the shade or the comparison changes.
  useEffect(() => {
    const el = canvas.current;
    const context = el?.getContext("2d");
    if (!el || !context || !pixels) return;
    const show = tinted && !showOriginal ? new ImageData(tintPixels(pixels.data, pixels.width, pixels.height, shade), pixels.width, pixels.height) : pixels;
    context.putImageData(show, 0, 0);
  }, [pixels, shade, tinted, showOriginal]);

  const aiShown = ai !== null && !showOriginal;
  const changed = tinted && !showOriginal && !blocked;
  return (
    <div className="lg:sticky lg:top-24">
      <div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-panel bg-sage">
        {/* Shown whenever the canvas cannot be used, so there is always a picture. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {blocked ? <img src={src} alt={alt} className="size-full object-contain" /> : null}
        <canvas ref={canvas} role="img" aria-label={alt} className={blocked ? "hidden" : "size-full object-contain"} />
        {/* eslint-disable-next-line @next/next/no-img-element -- an AI picture held only in this tab, never stored */}
        {aiShown ? <img src={ai} alt={t("ai.caption", { shade: shade.toUpperCase() })} className="absolute inset-0 size-full bg-sage object-contain" /> : null}
        {(tinted && !blocked) || ai !== null ? (
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            aria-pressed={showOriginal}
            className="type-label absolute bottom-3 right-3 min-h-11 rounded-control border border-field-border bg-ivory px-4 font-medium text-ink hover:bg-sage"
          >
            {showOriginal ? t("preview.showCustom") : t("preview.showOriginal")}
          </button>
        ) : null}
      </div>
      <p className="type-label mt-3 text-muted" aria-live="polite">
        {aiShown ? t("ai.caption", { shade: shade.toUpperCase() }) : blocked && tinted ? t("preview.blocked") : changed ? t("preview.approx") : t("preview.original", { colour: original })}
      </p>
    </div>
  );
}
