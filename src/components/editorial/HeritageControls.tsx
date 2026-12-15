import Link from "next/link";
import { Button } from "@/components/ui/Button";

const field = "type-body min-h-11 w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

export type HeritageControlsCopy = { search: string; placeholder: string; submit: string; state: string; allStates: string; clear: string };

/**
 * A plain form that sends its answers in the address, so a search can be shared,
 * restored by Back, and works before any script has loaded.
 */
export function HeritageControls({ copy, action, query, states, filtered }: { copy: HeritageControlsCopy; action: string; query: { q: string; state: string }; states: string[]; filtered: boolean }) {
  return (
    <form action={action} method="get" role="search" aria-label={copy.search} className="my-6 flex flex-wrap items-end gap-3">
      <label className="flex min-w-56 flex-1 flex-col gap-1">
        <span className="type-label font-semibold">{copy.search}</span>
        <input type="search" name="q" defaultValue={query.q} placeholder={copy.placeholder} maxLength={100} className={field} />
      </label>
      <label className="flex min-w-44 flex-col gap-1">
        <span className="type-label font-semibold">{copy.state}</span>
        <select name="state" defaultValue={query.state} className={field}>
          <option value="">{copy.allStates}</option>
          {states.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit">{copy.submit}</Button>
      {filtered ? (
        <Link href={action} className="type-body min-h-11 content-center font-semibold text-peacock underline underline-offset-4">
          {copy.clear}
        </Link>
      ) : null}
    </form>
  );
}
