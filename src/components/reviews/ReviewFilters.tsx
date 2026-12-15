"use client";

import { usePathname, useRouter } from "next/navigation";
import { makeTranslate } from "@/lib/translate";
import { SORTS, type ReviewFilter } from "@/modules/reviews/rules";

/**
 * Star filter, order and photos-only. They live in the address (so a filtered view can be
 * shared and the back button works) and each change goes to page one. The aggregate on the
 * page ignores them.
 */
export function ReviewFilters({ filter, copy }: { filter: ReviewFilter; copy: Record<string, string> }) {
  const t = makeTranslate(copy);
  const router = useRouter();
  const path = usePathname();

  function go(next: Partial<{ rating: string; sort: string; photos: boolean }>) {
    const rating = next.rating ?? (filter.rating ? String(filter.rating) : "");
    const sort = next.sort ?? filter.sort;
    const photos = next.photos ?? filter.photosOnly;
    const params = new URLSearchParams();
    if (rating) params.set("rating", rating);
    if (sort !== "recent") params.set("sort", sort);
    if (photos) params.set("photos", "1");
    const query = params.toString();
    router.replace(query ? `${path}?${query}` : path, { scroll: false });
  }

  const select = "type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 text-ink";
  return (
    <div role="group" aria-label={t("filters")} className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2">
        <span className="sr-only">{t("filter.rating")}</span>
        <select value={filter.rating ?? ""} onChange={(e) => go({ rating: e.target.value })} className={select}>
          <option value="">{t("filter.all")}</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {t("filter.stars", { n })}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        <span className="sr-only">{t("filter.sort")}</span>
        <select value={filter.sort} onChange={(e) => go({ sort: e.target.value })} className={select}>
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`sort.${s}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="type-body flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={filter.photosOnly} onChange={(e) => go({ photos: e.target.checked })} className="size-5 accent-peacock" />
        {t("filter.photos")}
      </label>
    </div>
  );
}
