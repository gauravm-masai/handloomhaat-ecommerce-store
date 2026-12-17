"use client";

import { useRef } from "react";
import type { Translate } from "@/lib/translate";
import type { DetailVariant } from "@/modules/storefront/product";

// The order columns appear in. A measurement the catalogue has but is not listed here is not shown.
const COLUMNS = ["bust", "waist", "shoulder", "length"] as const;

/** Measurements are stored in quarter inches, so 144 reads as 36. */
const inches = (quarters: number) => String(quarters / 4);

/** A table of what each size fits, in a dialog. Escape closes it and focus returns to the button that opened it. */
export function SizeGuide({ variants, t, onClose, men = false }: { variants: DetailVariant[]; t: Translate; onClose: () => void; men?: boolean }) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const mount = (node: HTMLDialogElement | null) => {
    dialog.current = node;
    if (node && !node.open) node.showModal();
  };
  const present = COLUMNS.filter((c) => variants.some((v) => v.measurements?.[c] !== undefined));

  return (
    <dialog
      ref={mount}
      aria-labelledby="size-guide-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
      className="m-auto w-[min(34rem,94vw)] rounded-panel bg-ivory p-6 text-ink backdrop:bg-peacock/60"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id="size-guide-title" className="type-section text-peacock">
          {t("size.guide.heading")}
        </h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label={t("size.close")} className="flex size-11 items-center justify-center rounded-full text-2xl text-peacock hover:bg-sage">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <p className="type-label mt-1 text-muted">{t("size.guide.note")}</p>
      <div className="mt-4 overflow-x-auto">
        <table className="type-body w-full text-left">
          <thead>
            <tr className="border-b border-gold">
              <th scope="col" className="py-2 pr-4 font-semibold">
                {t("size")}
              </th>
              {present.map((c) => (
                <th key={c} scope="col" className="py-2 pr-4 font-semibold">
                  {t(men && c === "bust" ? "size.chest" : `size.${c}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {variants.filter((v) => v.size).map((v) => (
              <tr key={v.id} className="border-b border-sage">
                <th scope="row" className="py-2 pr-4 font-medium">
                  {v.size}
                </th>
                {present.map((c) => (
                  <td key={c} className="py-2 pr-4">
                    {v.measurements?.[c] !== undefined ? inches(v.measurements[c]) : "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </dialog>
  );
}
