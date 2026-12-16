"use client";

import { Button } from "@/components/ui/Button";
import type { EditorImage } from "@/modules/catalog/staff/editor";
import { control, Note, textButton } from "../ui";

export type VariantRowForm = { key: string; id: string | null; sku: string; colour: string; size: string; price: string; active: boolean };
/** A photo and the SKU row it shows, or null when it is for every SKU. */
export type ImageForm = { id: string; altText: string; variantKey: string | null };

type Props = {
  variants: VariantRowForm[];
  images: ImageForm[];
  pictures: EditorImage[];
  /** May add, retire and restore SKUs. */
  canList: boolean;
  canPrice: boolean;
  canPhoto: boolean;
  showPrices: boolean;
  onChange: (variants: VariantRowForm[], images: ImageForm[]) => void;
};

export function ProductVariants({ variants, images, pictures, canList, canPrice, canPhoto, showPrices, onChange }: Props) {
  const patch = (key: string, change: Partial<VariantRowForm>) => onChange(variants.map((v) => (v.key === key ? { ...v, ...change } : v)), images);
  const remove = (key: string) =>
    onChange(
      variants.filter((v) => v.key !== key),
      images.map((i) => (i.variantKey === key ? { ...i, variantKey: null } : i)),
    );
  const add = () => onChange([...variants, { key: crypto.randomUUID(), id: null, sku: "", colour: "", size: "", price: "", active: true }], images);
  // One photo each: choosing it lets go of the one this SKU had.
  const photo = (key: string, imageId: string) =>
    onChange(
      variants,
      images.map((i) => (i.id === imageId ? { ...i, variantKey: key } : i.variantKey === key ? { ...i, variantKey: null } : i)),
    );
  const label = "type-label flex flex-col gap-1 font-semibold";

  return (
    <div className="flex flex-col gap-4">
      <p className="type-label text-muted">
        A product without options has one SKU. Prices are in rupees and include tax; offers never change them. A saved SKU keeps its code, colour and size: to correct one, remove it and add another.
      </p>
      {canList ? (
        <Button variant="secondary" className="self-start" onClick={add}>
          ＋ Add SKU
        </Button>
      ) : null}
      {variants.length === 0 ? <Note>No SKUs yet. A product needs at least one priced SKU before it can be published.</Note> : null}
      <ul className="flex flex-col gap-3">
        {variants.map((v, n) => {
          const name = v.sku || `new SKU ${n + 1}`;
          const saved = v.id !== null;
          const chosen = images.find((i) => i.variantKey === v.key)?.id ?? "";
          const identity = (key: "sku" | "colour" | "size", text: string, width: number) => (
            <label className={label}>
              {text}
              <input value={v[key]} maxLength={width} readOnly={saved} disabled={!canList} onChange={(e) => patch(v.key, { [key]: e.target.value })} className={`${control} font-normal ${saved ? "bg-sage" : ""}`} />
            </label>
          );
          return (
            <li key={v.key}>
              <fieldset className="flex flex-col gap-3 rounded-control border border-parchment p-3">
                <legend className="type-label px-1 font-semibold">
                  {name}
                  {v.active ? "" : " (retired)"}
                </legend>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {identity("sku", "SKU", 60)}
                  {identity("colour", "Colour", 40)}
                  {identity("size", "Size", 40)}
                  {showPrices ? (
                    <label className={label}>
                      Base price (₹)
                      <input inputMode="decimal" value={v.price} maxLength={14} disabled={!canPrice} onChange={(e) => patch(v.key, { price: e.target.value })} className={`${control} font-normal`} />
                    </label>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <label className={`${label} min-w-60`}>
                    Variant photo
                    <select value={chosen} disabled={!canPhoto || !v.active} onChange={(e) => photo(v.key, e.target.value)} className={`${control} font-normal`}>
                      <option value="">No photo of its own</option>
                      {images.map((i, at) => {
                        const other = variants.find((o) => o.key === i.variantKey && o.key !== v.key);
                        return (
                          <option key={i.id} value={i.id}>
                            Photo {at + 1}: {pictures.find((p) => p.id === i.id)?.altText}
                            {other ? ` (now on ${other.sku || "a new SKU"})` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                  {!canList ? null : !v.active ? (
                    <button type="button" className={textButton} onClick={() => patch(v.key, { active: true })}>
                      Restore
                    </button>
                  ) : (
                    <button type="button" className={textButton} aria-label={`Remove ${name}`} onClick={() => remove(v.key)}>
                      Remove SKU
                    </button>
                  )}
                </div>
              </fieldset>
            </li>
          );
        })}
      </ul>
      <Note>A removed SKU that is in a bag or an order is retired instead of deleted. Bags that hold a repriced SKU show the old and new price before purchase; confirmed orders keep what was paid.</Note>
    </div>
  );
}
