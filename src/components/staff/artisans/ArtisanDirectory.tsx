"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import { createMakerAction } from "@/modules/artisans/actions";
import { LOGIN_LABELS, MAKER_PAGE_SIZE, makerSearch, type MakerField, type MakerQuery } from "@/modules/artisans/rules";
import type { MakerDirectory, MakerRow } from "@/modules/artisans/service";
import { STATES } from "@/modules/checkout/contracts";
import { weaverHref } from "@/modules/content/links";
import { Dialog } from "../Dialog";
import { Alert, Avatar, control, Note, PageHeading, Pager, Panel, Pill, td, textButton, th } from "../ui";

const FIELD_PROBLEMS: Record<MakerField, string> = {
  name: "Enter a name of up to 64 characters.",
  location: "Enter the town or village, up to 60 characters.",
  state: "Choose a state.",
  specialities: "Enter between 1 and 10 crafts or techniques, separated by commas.",
  story: "Enter the maker's story, up to 2,000 characters.",
};
const PROBLEMS: Record<string, string> = {
  invalid: "The form could not be read. Close this window and try again.",
  denied: "You no longer have permission to do this. No changes were made.",
  server: "Something went wrong and nothing was saved. Try again.",
};

const loginPill = (login: MakerRow["login"]) => <Pill tone={login === "disabled" ? "off" : "plain"}>{LOGIN_LABELS[login]}</Pill>;

function Portrait({ maker }: { maker: MakerRow }) {
  if (!maker.image) return <Avatar name={maker.name} />;
  return (
    <span className="relative block size-12 shrink-0 overflow-hidden rounded-control bg-sage">
      <CatalogImage src={maker.image.url} srcSet={maker.image.srcSet} alt="" fill sizes="48px" className="object-cover" />
    </span>
  );
}

export function ArtisanDirectory({ directory, selected }: { directory: MakerDirectory; selected: MakerRow | null }) {
  const router = useRouter();
  const path = usePathname();
  const { query, rows, total, page, pages, states } = directory;
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState(query.q);
  const [pending, startTransition] = useTransition();
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(debounce.current), []);

  // Filters and the open record live in the address, so they survive a reload and the back button.
  const go = (changes: Partial<MakerQuery> & { maker?: string }) => {
    // Any move cancels a search still waiting to be sent, or it would undo this one.
    clearTimeout(debounce.current);
    const { maker = selected?.id ?? "", ...filters } = changes;
    startTransition(() => router.replace(`${path}${makerSearch({ ...query, q: search, page: 1, ...filters }, maker)}`, { scroll: false }));
  };
  const open = (maker: string) => go({ page: search === query.q ? page : 1, maker });
  const clear = () => {
    setSearch("");
    go({ q: "", state: "" });
  };
  const filtered = Boolean(query.q || query.state);

  return (
    <>
      <PageHeading
        title="Artisans & weavers"
        action={
          <Button variant="accent" onClick={() => setAdding(true)}>
            ＋ Add artisan
          </Button>
        }
      />
      <p role="status" className={notice ? "type-label mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
        {notice}
      </p>

      <Panel>
        <div className="flex flex-wrap gap-3 p-4">
          <input
            type="search"
            aria-label="Search name, code, state, town or craft"
            placeholder="Search name, code, state, town or craft"
            value={search}
            maxLength={100}
            onChange={(e) => {
              const q = e.target.value;
              setSearch(q);
              clearTimeout(debounce.current);
              debounce.current = setTimeout(() => go({ q }), 300);
            }}
            className={cn(control, "min-w-56 flex-1")}
          />
          <select aria-label="State" value={query.state} onChange={(e) => go({ state: e.target.value })} className={cn(control, "min-w-40")}>
            <option value="">All states</option>
            {states.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button type="button" className={textButton} onClick={clear}>
            Clear
          </button>
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 border-t border-parchment p-10 text-center">
            <p className="type-body">{filtered ? "No makers match these filters." : "There are no makers yet."}</p>
            {filtered ? (
              <Button variant="secondary" onClick={clear}>
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <div className={cn("relative overflow-x-auto", pending && "opacity-60")} aria-busy={pending || undefined}>
            <table className="w-full border-collapse">
              <caption className="sr-only">Artisans and weavers</caption>
              <thead className="bg-sage">
                <tr>
                  <th scope="col" className={th} aria-sort={query.sort === "asc" ? "ascending" : "descending"}>
                    <button type="button" className="min-h-8 font-semibold uppercase tracking-wider" onClick={() => go({ sort: query.sort === "asc" ? "desc" : "asc" })}>
                      Maker {query.sort === "asc" ? "↑" : "↓"}
                    </button>
                  </th>
                  <th scope="col" className={th}>Location</th>
                  <th scope="col" className={th}>Specialities</th>
                  <th scope="col" className={th}>Products</th>
                  <th scope="col" className={th}>Login</th>
                  <th scope="col" className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-parchment hover:bg-sage/40">
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <Portrait maker={row} />
                        <span>
                          <span className="block font-semibold">{row.name}</span>
                          <span className="block text-muted">{row.code}</span>
                        </span>
                      </div>
                    </td>
                    <td className={td}>
                      <span className="block">{row.location}</span>
                      <span className="block text-muted">{row.state}</span>
                    </td>
                    <td className={td}>{row.specialities.join(", ")}</td>
                    <td className={td}>{row.products}</td>
                    <td className={td}>{loginPill(row.login)}</td>
                    <td className={cn(td, "text-right")}>
                      <button type="button" className={textButton} aria-label={`View ${row.name}, ${row.code}`} onClick={() => open(row.id)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total ? <Pager page={page} pages={pages} total={total} size={MAKER_PAGE_SIZE} onPage={(n) => go({ page: n })} /> : null}
      </Panel>

      {adding ? (
        <Dialog title="Add artisan" onClose={() => setAdding(false)}>
          <NewMakerForm
            onCancel={() => setAdding(false)}
            onSaved={(id) => {
              setAdding(false);
              setNotice("Profile created.");
              open(id);
            }}
          />
        </Dialog>
      ) : null}

      {selected && !adding ? (
        <Dialog title={selected.name} onClose={() => open("")}>
          <p className="type-label text-muted">
            {selected.code} · {selected.location}, {selected.state}
          </p>
          <p className="type-label">{selected.specialities.join(", ")}</p>
          <p className="type-body whitespace-pre-line">{selected.story}</p>
          <p className="type-label">Linked products: {selected.products}</p>
          <div className="flex items-center gap-3">
            <span className="type-label">Staff login</span>
            {loginPill(selected.login)}
          </div>
          <Note>Access Administration links and disables logins. You can maintain this profile with or without one.</Note>
          <div className="flex flex-wrap items-center gap-4">
            <ButtonLink href={`/internal/artisans/${selected.id}`} variant="accent">
              Edit profile
            </ButtonLink>
            <Link href={weaverHref(selected.slug)} target="_blank" className={textButton}>
              View public page (new tab)
            </Link>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

/** What was typed stays on screen when saving fails. */
function NewMakerForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: (id: string) => void }) {
  // One id for this form, so sending it twice makes one profile.
  const [id] = useState(() => crypto.randomUUID());
  const [values, setValues] = useState<Record<MakerField, string>>({ name: "", location: "", state: "", specialities: "", story: "" });
  const [problem, setProblem] = useState("");
  const [pending, start] = useTransition();
  const set = (field: MakerField) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (problem === field) setProblem("");
  };
  const error = (field: MakerField) => (problem === field ? FIELD_PROBLEMS[field] : undefined);

  const send = (event: FormEvent) => {
    event.preventDefault();
    setProblem("");
    start(async () => {
      try {
        const result = await createMakerAction({ id, ...values });
        if (result.ok) onSaved(result.id);
        else setProblem(result.problem);
      } catch {
        setProblem("server");
      }
    });
  };

  return (
    <form onSubmit={send} noValidate className="flex flex-col gap-4">
      <p className="type-label text-muted">Create a maker profile without an email or login. It appears in the public weaver directory at once.</p>
      <Field label="Full name" value={values.name} maxLength={64} autoComplete="off" onChange={set("name")} error={error("name")} />
      <Field label="Town or village" value={values.location} maxLength={60} autoComplete="off" onChange={set("location")} error={error("location")} />
      <label className="type-label flex flex-col gap-2 font-medium">
        State
        <select value={values.state} onChange={set("state")} aria-invalid={problem === "state" || undefined} className={cn(control, "font-normal")}>
          <option value="">Choose a state</option>
          {STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      {problem === "state" ? <Alert>{FIELD_PROBLEMS.state}</Alert> : null}
      <Field label="Crafts and techniques" help="Separate with commas." value={values.specialities} maxLength={600} autoComplete="off" onChange={set("specialities")} error={error("specialities")} />
      <label className="type-label flex flex-col gap-2 font-medium">
        Maker story
        <textarea rows={5} maxLength={2000} value={values.story} onChange={set("story")} aria-invalid={problem === "story" || undefined} className={cn(control, "py-2 font-normal")} />
      </label>
      {problem === "story" ? <Alert>{FIELD_PROBLEMS.story}</Alert> : null}
      {PROBLEMS[problem] ? <Alert>{PROBLEMS[problem]}</Alert> : null}
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="accent" pending={pending} pendingLabel="Saving…">
          Create profile
        </Button>
      </div>
    </form>
  );
}
