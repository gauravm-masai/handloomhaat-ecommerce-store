"use client";

import { useState } from "react";
import { STITCH_KEYS, type StitchOptions } from "@/modules/cart/config";
import { isSaree, STITCH_LABELS, type Personalisation } from "@/modules/catalog/staff/personalisation-rules";
import { rupeesToPaise } from "@/modules/catalog/staff/variant-rules";
import { formatInr } from "@/lib/money";
import { quote, type PricingPolicy } from "@/modules/pricing/quote";
import { control, Note, textButton } from "../ui";

type Props = {
  value: Personalisation;
  productType: string;
  /** SKUs on sale with the price as typed; empty when the reader may not see prices. */
  prices: { key: string; label: string; price: string }[];
  policy: PricingPolicy;
  suggestions: StitchOptions;
  canEdit: boolean;
  onChange: (next: Personalisation) => void;
};

const CASES = [
  { label: "Ready", stitching: false, customColour: false },
  { label: "Stitching", stitching: true, customColour: false },
  { label: "Custom colour", stitching: false, customColour: true },
  { label: "Both", stitching: true, customColour: true },
];

export function ProductPersonalisation({ value, productType, prices, policy, suggestions, canEdit, onChange }: Props) {
  const [chosen, setChosen] = useState("");
  const saree = isSaree(productType);
  const sku = prices.find((p) => p.key === chosen) ?? prices[0];
  const paise = Number((sku && rupeesToPaise(sku.price)) || 0);

  const setList = (key: keyof StitchOptions, list: string[]) => onChange({ ...value, stitching: { ...value.stitching, [key]: list } });
  const toggle = (label: string, checked: boolean, disabled: boolean, set: (on: boolean) => void) => (
    <label className="type-body flex min-h-11 items-center gap-3 font-semibold">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => set(e.target.checked)} />
      {label}
    </label>
  );

  return (
    <div className="flex flex-col gap-6">
      {canEdit ? null : <Note>Your role can view these choices but not change them.</Note>}

      <section className="flex flex-col gap-2">
        <h2 className="type-section text-peacock">Custom colour</h2>
        {toggle("Offer a custom colour", value.customColourAllowed, !canEdit, (on) => onChange({ ...value, customColourAllowed: on }))}
        <p className="type-label text-muted">Shoppers may pick any shade from the palette, a colour picker or a reference photo. The weaver does not approve it first.</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-section text-peacock">Blouse stitching</h2>
        {/* It can always be switched off, so a product that stopped being a saree is not stuck. */}
        {toggle("Offer blouse stitching", value.stitchingAllowed, !canEdit || (!saree && !value.stitchingAllowed), (on) => onChange({ ...value, stitchingAllowed: on }))}
        {saree ? null : <Note>Stitching is for sarees only. The product type is set on the Details tab.</Note>}
        {value.stitchingAllowed ? (
          <div className="grid gap-4 md:grid-cols-2">
            {STITCH_KEYS.map((key) => (
              <fieldset key={key} className="flex flex-col gap-2 rounded-control border border-parchment p-3">
                <legend className="type-label px-1 font-semibold">{STITCH_LABELS[key].many}</legend>
                {value.stitching[key].map((option, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      aria-label={`${STITCH_LABELS[key].many}, choice ${i + 1}`}
                      value={option}
                      maxLength={80}
                      list={`suggest-${key}`}
                      disabled={!canEdit}
                      onChange={(e) => setList(key, value.stitching[key].map((o, j) => (j === i ? e.target.value : o)))}
                      className={`${control} min-w-0 flex-1`}
                    />
                    {canEdit ? (
                      <button type="button" className={textButton} aria-label={`Remove ${option || `${STITCH_LABELS[key].one} ${i + 1}`}`} onClick={() => setList(key, value.stitching[key].filter((_, j) => j !== i))}>
                        Remove
                      </button>
                    ) : null}
                  </div>
                ))}
                {canEdit && value.stitching[key].length < 20 ? (
                  <button type="button" className={`${textButton} self-start`} onClick={() => setList(key, [...value.stitching[key], ""])}>
                    + Add {STITCH_LABELS[key].one}
                  </button>
                ) : null}
                <datalist id={`suggest-${key}`}>
                  {suggestions[key].map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </fieldset>
            ))}
          </div>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-section text-peacock">Fees and delivery</h2>
        {prices.length > 1 ? (
          <label className="type-label flex flex-col gap-1 font-semibold">
            Show fees for
            <select value={sku?.key} onChange={(e) => setChosen(e.target.value)} className={`${control} max-w-md font-normal`}>
              {prices.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <table className="type-label w-full max-w-xl text-left">
          <thead>
            <tr className="bg-sage text-peacock">
              <th className="px-3 py-2">Selection</th>
              <th className="px-3 py-2">Delivery</th>
              <th className="px-3 py-2">Fee</th>
              <th className="px-3 py-2">Total</th>
            </tr>
          </thead>
          <tbody>
            {CASES.filter((c) => (!c.stitching || value.stitchingAllowed) && (!c.customColour || value.customColourAllowed)).map((c) => {
              const q = quote(paise, c, policy);
              return (
                <tr key={c.label} className="border-b border-parchment">
                  <th scope="row" className="px-3 py-2">{c.label}</th>
                  <td className="px-3 py-2">{q.days} days</td>
                  <td className="px-3 py-2">{paise ? formatInr(q.totalPaise - q.basePaise) : "—"}</td>
                  <td className="px-3 py-2">{paise ? formatInr(q.totalPaise) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="type-label text-muted">Finance sets the rates and Customer Support sets the delivery days. Totals are before offers; delivery is free.</p>
      </section>
    </div>
  );
}
