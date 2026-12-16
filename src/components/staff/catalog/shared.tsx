"use client";

import { useState, useTransition } from "react";
import type { CatalogActionResult } from "@/modules/catalog/staff/actions";
import type { PickableProduct } from "@/modules/catalog/staff/taxonomy";
import { control } from "../ui";

export const PROBLEMS: Record<string, string> = {
  name: "Enter a name of up to 60 characters, using letters or numbers and no “>”.",
  duplicate: "That name is already used at this level.",
  cycle: "A category cannot go inside itself or one of its own subcategories.",
  depth: "Categories can be three levels deep at most.",
  missing: "That record no longer exists. Close this window and check the list.",
  products: "Choose at least one published product.",
  reassign: "Choose where its products and subcategories should move.",
  offer: "An offer uses this collection, so it cannot be removed.",
  denied: "You no longer have permission to do this. No changes were made.",
  server: "Something went wrong and nothing was saved. Try again.",
};

/** Runs one save at a time and keeps the reason it was refused. */
export function useSave(onDone: (notice: string) => void) {
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();
  const save = (work: () => Promise<CatalogActionResult>, notice: string) =>
    startTransition(async () => {
      setProblem("");
      try {
        const result = await work();
        if (result.ok) onDone(notice);
        else setProblem(PROBLEMS[result.problem]);
      } catch {
        setProblem(PROBLEMS.server);
      }
    });
  return { problem, pending, save };
}

/** A searchable tick list of products. */
export function ProductPicker({
  legend,
  products,
  chosen,
  onChange,
  hint,
}: {
  legend: string;
  products: PickableProduct[];
  chosen: string[];
  onChange: (ids: string[]) => void;
  /** Extra words beside a product, such as where it is now. */
  hint?: (product: PickableProduct) => string;
}) {
  const [search, setSearch] = useState("");
  const wanted = search.trim().toLowerCase();
  const shown = products.filter((p) => `${p.name} ${p.code}`.toLowerCase().includes(wanted));

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="type-label font-semibold">
        {legend} ({chosen.length} chosen)
      </legend>
      <input type="search" aria-label={`Search: ${legend}`} placeholder="Search name or code" value={search} onChange={(e) => setSearch(e.target.value)} className={control} />
      <ul className="max-h-56 overflow-y-auto rounded-control border border-parchment">
        {shown.map((p) => (
          <li key={p.id}>
            <label className="type-label flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1 hover:bg-sage">
              <input type="checkbox" checked={chosen.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...chosen, p.id] : chosen.filter((id) => id !== p.id))} />
              <span>
                <span className="block">{p.name}</span>
                <span className="block text-muted">{[p.code, hint?.(p)].filter(Boolean).join(" · ")}</span>
              </span>
            </label>
          </li>
        ))}
        {shown.length === 0 ? <li className="type-label p-3 text-muted">No products match.</li> : null}
      </ul>
    </fieldset>
  );
}
