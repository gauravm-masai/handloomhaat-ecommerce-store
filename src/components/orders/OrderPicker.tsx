"use client";

import { useRouter } from "next/navigation";

export type PickerOption = { id: string; label: string };

/** Switches between the shopper's own orders. The page for the chosen one reads its own data. */
export function OrderPicker({ options, current, label }: { options: PickerOption[]; current: string; label: string }) {
  const router = useRouter();
  return (
    <select
      aria-label={label}
      value={current}
      onChange={(e) => router.push(`/account/orders/${e.target.value}`)}
      className="type-body min-h-11 max-w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink"
    >
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
