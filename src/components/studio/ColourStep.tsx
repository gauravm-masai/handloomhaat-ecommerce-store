"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Translate } from "@/lib/translate";
import { dominantShade, isShade } from "@/modules/cart/shade";
import { chip, linkButton } from "./styles";

/**
 * Step one. A shade of the maker's palette, any colour from the picker, or the main
 * colour of a reference photo. The photo is read in this browser and thrown away:
 * only the chosen colour is kept.
 */
export function ColourStep({
  current,
  shade,
  palette,
  fee,
  percent,
  days,
  t,
  onShade,
  words,
  children,
}: {
  /** The colour the piece comes in. */
  current: string;
  shade: string;
  palette: string[];
  fee: string;
  percent: number;
  days: number;
  t: Translate;
  onShade: (shade: string) => void;
  /** The describe-a-colour box, Shown after the palette and picker. */
  words?: ReactNode;
  /** Shown under the colour choices (the optional AI preview). */
  children?: ReactNode;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState("");
  const [error, setError] = useState(false);
  const reading = useRef(0);

  // A colour chosen elsewhere (such as from words) shows in the picker too.
  useEffect(() => {
    if (picker.current && isShade(shade)) picker.current.value = shade;
  }, [shade]);

  function choose(next: string) {
    setError(false);
    if (picker.current && isShade(next)) picker.current.value = next;
    onShade(next);
  }

  async function readPhoto(file: File | undefined) {
    if (!file) return;
    const mark = ++reading.current;
    setError(false);
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("format");
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("canvas");
      context.drawImage(bitmap, 0, 0, 64, 64);
      bitmap.close();
      const result = dominantShade(context.getImageData(0, 0, 64, 64).data);
      if (!result) throw new Error("empty");
      // A newer choice of photo wins over a slower, older one.
      if (mark === reading.current) setFound(result);
    } catch {
      if (mark === reading.current) {
        setFound("");
        setError(true);
      }
    }
  }

  return (
    <section aria-labelledby="studio-colour" className="flex flex-col gap-5">
      <div>
        <h2 id="studio-colour" className="type-section text-peacock">
          {t("colour.heading")}
        </h2>
        <p className="type-body mt-1">{t("colour.intro", { colour: current })}</p>
      </div>

      <div role="status" className="type-body flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-semibold">
          {isShade(shade) ? <span aria-hidden="true" className="size-6 rounded-control border border-taupe" style={{ backgroundColor: shade }} /> : null}
          {shade ? t("colour.chosen", { shade: shade.toUpperCase() }) : t("colour.original", { colour: current })}
        </span>
        {shade ? (
          <button type="button" onClick={() => choose("")} className={linkButton}>
            {t("colour.reset")}
          </button>
        ) : null}
      </div>

      {palette.length > 0 ? (
        <div role="group" aria-label={t("colour.palette")} className="flex flex-wrap gap-2">
          {palette.map((name) => (
            <button key={name} type="button" aria-pressed={shade === name} onClick={() => choose(name)} className={chip(shade === name)}>
              {name}
            </button>
          ))}
        </div>
      ) : null}

      <label className="type-body flex min-h-11 items-center gap-3 font-medium">
        <input ref={picker} type="color" aria-label={t("colour.picker")} onChange={(e) => choose(e.target.value.toLowerCase())} className="h-11 w-16 cursor-pointer" />
        {t("colour.picker")}
      </label>

      {words}

      <div className="flex flex-col gap-2 border-t border-sage pt-4">
        <h3 className="type-body flex flex-wrap items-center gap-2 font-semibold">
          {t("colour.photo.heading")}
          <span className="type-label rounded-control border border-peacock px-2 py-0.5 text-peacock">{t("colour.photo.badge")}</span>
        </h3>
        <p className="type-label text-muted">{t("colour.photo.help")}</p>
        <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={t("colour.photo.label")} onChange={(e) => void readPhoto(e.target.files?.[0])} className="min-h-11" />
        <p role="alert" className="type-label font-medium text-error empty:hidden">
          {error ? t("colour.photo.error") : ""}
        </p>
        {found ? (
          <button type="button" onClick={() => choose(found)} className={chip(shade === found)}>
            <span aria-hidden="true" className="mr-2 size-5 rounded-control border border-taupe" style={{ backgroundColor: found }} />
            {t("colour.photo.use", { shade: found.toUpperCase() })}
          </button>
        ) : null}
      </div>

      {children}

      <p className="type-body rounded-panel bg-sage p-4">{t("colour.note", { fee, percent, days })}</p>
    </section>
  );
}
