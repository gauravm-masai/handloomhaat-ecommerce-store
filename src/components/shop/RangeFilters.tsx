"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { makeTranslate } from "@/lib/translate";
import { useListing } from "./ListingShell";

const field = "type-label min-h-11 w-full min-w-0 rounded-control border border-field-border bg-ivory px-2 py-1 text-ink";

/** The category, and a price range in whole rupees with both ends included. */
export function RangeFilters({
  copy,
  categories,
  category,
  min,
  max,
  invalid,
}: {
  copy: Record<string, string>;
  categories: { value: string; label: string }[];
  category: string | null;
  min: number | null;
  max: number | null;
  invalid: boolean;
}) {
  const t = makeTranslate(copy);
  const { update } = useListing();
  const [low, setLow] = useState(min?.toString() ?? "");
  const [high, setHigh] = useState(max?.toString() ?? "");

  const apply = (event: FormEvent) => {
    event.preventDefault();
    update((params) => {
      for (const [key, value] of [["min", low], ["max", high]] as const) {
        if (/^\d{1,9}$/.test(value)) params.set(key, value);
        else params.delete(key);
      }
    });
  };

  return (
    <div className="flex flex-col gap-3 border-b border-sage py-3">
      <label className="type-label flex flex-col gap-1 font-medium text-ink">
        {t("category")}
        <select
          value={category ?? ""}
          onChange={(e) => update((params) => (e.target.value ? params.set("category", e.target.value) : params.delete("category")))}
          className={field}
        >
          <option value="">{t("category.all")}</option>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <form onSubmit={apply} noValidate className="flex flex-col gap-2">
        <fieldset className="flex items-center gap-2">
          <legend className="type-label mb-1 font-medium text-ink">{t("range")}</legend>
          <input type="number" min={0} inputMode="numeric" value={low} onChange={(e) => setLow(e.target.value)} aria-label={t("range.min")} placeholder={t("range.min.short")} aria-invalid={invalid || undefined} className={field} />
          <input type="number" min={0} inputMode="numeric" value={high} onChange={(e) => setHigh(e.target.value)} aria-label={t("range.max")} placeholder={t("range.max.short")} aria-invalid={invalid || undefined} className={field} />
        </fieldset>
        {invalid ? (
          <p role="alert" className="type-label font-medium text-madder">
            {t("range.invalid")}
          </p>
        ) : null}
        <Button type="submit" variant="secondary">
          {t("range.apply")}
        </Button>
      </form>
    </div>
  );
}
