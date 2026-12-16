"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { cn } from "@/lib/cn";
import { linkProductAction } from "@/modules/artisans/actions";
import { LINK_PAGE_SIZE, linkSearch, type LinkQuery } from "@/modules/artisans/link-rules";
import type { LinkDirectory, LinkRow, MakerChoice } from "@/modules/artisans/links";
import { passportRows } from "@/modules/catalog/passport";
import { STATUS_LABELS } from "@/modules/catalog/staff/query";
import { Dialog } from "../Dialog";
import { Alert, control, Note, PageHeading, Pager, Panel, Pill, td, textButton, th } from "../ui";

const PROBLEMS: Record<string, string> = {
  conflict: "This product changed while you were reviewing. Check its current maker, then choose again.",
  missing: "That product no longer exists.",
  maker: "That maker profile no longer exists. Choose again.",
  denied: "You no longer have permission to do this. No changes were made.",
  server: "Something went wrong and nothing was saved. Try again.",
};

type Open = { id: string; view: "link" | "passport" } | null;

export function ProductLinks({ directory, makers, labels }: { directory: LinkDirectory; makers: MakerChoice[]; labels: Record<string, string> }) {
  const router = useRouter();
  const path = usePathname();
  const { query, rows, total, page, pages } = directory;
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState(query.q);
  const [pending, startTransition] = useTransition();
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(debounce.current), []);

  const go = (changes: Partial<LinkQuery>) => {
    // Any move cancels a search still waiting to be sent, or it would undo this one.
    clearTimeout(debounce.current);
    startTransition(() => router.replace(`${path}${linkSearch({ ...query, q: search, page: 1, ...changes })}`, { scroll: false }));
  };
  const clear = () => {
    setSearch("");
    go({ q: "", link: "", status: "" });
  };
  const filtered = Boolean(query.q || query.link || query.status);
  // Read from the rows each time, so a refreshed record is what the window shows.
  const selected = rows.find((r) => r.id === open?.id);

  return (
    <>
      <PageHeading title="Product links" />
      <p role="status" className={notice ? "type-label mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
        {notice}
      </p>
      <Panel>
        <div className="flex flex-wrap gap-3 p-4">
          <input
            type="search"
            aria-label="Search product, code or maker"
            placeholder="Search product, code or maker"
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
          <select aria-label="Maker link" value={query.link} onChange={(e) => go({ link: e.target.value as LinkQuery["link"] })} className={control}>
            <option value="">Linked and unlinked</option>
            <option value="linked">Linked</option>
            <option value="unlinked">Unlinked</option>
          </select>
          <select aria-label="Publication status" value={query.status} onChange={(e) => go({ status: e.target.value as LinkQuery["status"] })} className={control}>
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
          <button type="button" className={textButton} onClick={clear}>
            Clear
          </button>
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 border-t border-parchment p-10 text-center">
            <p className="type-body">{filtered ? "No products match these filters." : "There are no products yet."}</p>
            {filtered ? (
              <Button variant="secondary" onClick={clear}>
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <div className={cn("relative overflow-x-auto", pending && "opacity-60")} aria-busy={pending || undefined}>
            <table className="w-full border-collapse">
              <caption className="sr-only">Products and their makers</caption>
              <thead className="bg-sage">
                <tr>
                  <th scope="col" className={th}>Product</th>
                  <th scope="col" className={th}>Maker</th>
                  <th scope="col" className={th}>Weave / origin</th>
                  <th scope="col" className={th}>Status</th>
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
                        <span className="relative block h-15 w-12 shrink-0 overflow-hidden rounded-control bg-sage">
                          {row.cover ? <CatalogImage src={row.cover.url} srcSet={row.cover.srcSet} alt="" fill sizes="48px" className="object-cover" /> : null}
                        </span>
                        <span>
                          <span className="block font-semibold">{row.name}</span>
                          <span className="block text-muted">{row.code}</span>
                        </span>
                      </div>
                    </td>
                    <td className={td}>
                      <span className="block">{row.maker?.name ?? "Unlinked"}</span>
                      {row.maker ? <span className="block text-muted">{row.maker.code}</span> : null}
                    </td>
                    <td className={td}>
                      <span className="block">{row.weave ?? "Not set"}</span>
                      <span className="block text-muted">{row.state ?? "Not set"}</span>
                    </td>
                    <td className={td}>
                      <Pill tone={row.status === "PUBLISHED" ? "plain" : "off"}>{STATUS_LABELS[row.status]}</Pill>
                    </td>
                    <td className={cn(td, "whitespace-nowrap text-right")}>
                      <button type="button" className={cn(textButton, "mr-4")} aria-label={`Passport of ${row.name}`} onClick={() => setOpen({ id: row.id, view: "passport" })}>
                        Passport
                      </button>
                      <button
                        type="button"
                        className={textButton}
                        aria-label={`${row.maker ? "Change maker of" : "Link maker to"} ${row.name}`}
                        onClick={() => {
                          setNotice("");
                          setOpen({ id: row.id, view: "link" });
                        }}
                      >
                        {row.maker ? "Change maker" : "Link maker"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total ? <Pager page={page} pages={pages} total={total} size={LINK_PAGE_SIZE} onPage={(n) => go({ page: n })} /> : null}
      </Panel>

      {selected && open?.view === "passport" ? (
        <Dialog title="Digital craft passport" onClose={() => setOpen(null)}>
          <p className="type-body font-semibold">{selected.name}</p>
          <dl className="type-label grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            {passportRows(selected.passport).map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="font-semibold">{labels[key]}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {selected.maker ? null : <Note>No maker is linked yet.</Note>}
          {selected.onStore ? (
            <Link href={`/products/${selected.slug}`} target="_blank" className={textButton}>
              View in the store (new tab)
            </Link>
          ) : (
            <p className="type-label text-muted">Shoppers cannot see this piece: it is not a published, public product.</p>
          )}
        </Dialog>
      ) : null}

      {selected && open?.view === "link" ? (
        <LinkDialog
          key={selected.id}
          product={selected}
          makers={makers}
          onClose={() => setOpen(null)}
          onConflict={() => router.refresh()}
          onSaved={(maker) => {
            setOpen(null);
            setNotice(`${selected.name} is now credited to ${maker}.`);
          }}
        />
      ) : null}
    </>
  );
}

type LinkProps = { product: LinkRow; makers: MakerChoice[]; onClose: () => void; onConflict: () => void; onSaved: (maker: string) => void };

/** Choose a maker, then review the change before it is saved. */
function LinkDialog({ product, makers, onClose, onConflict, onSaved }: LinkProps) {
  const [chosen, setChosen] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [problem, setProblem] = useState("");
  const [pending, start] = useTransition();
  const maker = makers.find((m) => m.id === chosen);

  const confirm = () =>
    start(async () => {
      setProblem("");
      try {
        const result = await linkProductAction(product.id, product.version, chosen);
        if (result.ok) return onSaved(maker!.name);
        setProblem(PROBLEMS[result.problem]);
        setReviewing(false);
        if (result.problem === "conflict") onConflict();
      } catch {
        setProblem(PROBLEMS.server);
      }
    });

  return (
    <Dialog title={product.maker ? "Change maker" : "Link maker"} onClose={onClose}>
      <p className="type-body font-semibold">{product.name}</p>
      <p className="type-label text-muted">
        {product.code} · Current maker: {product.maker?.name ?? "none"}
      </p>
      {problem ? <Alert>{problem}</Alert> : null}

      {reviewing && maker ? (
        <>
          <dl className="type-label grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="font-semibold">From</dt>
            <dd>{product.maker ? `${product.maker.name} · ${product.maker.code}` : "No maker"}</dd>
            <dt className="font-semibold">To</dt>
            <dd>
              {maker.name} · {maker.code}, {maker.location}, {maker.state}
            </dd>
          </dl>
          <Note>The store, both weaver pages and the craft passport change at once. Orders already placed keep the maker they were bought from.</Note>
          {product.state && product.state !== maker.state ? (
            <Note>
              The product&rsquo;s state of origin stays {product.state}, though this maker is in {maker.state}. Ask the Catalog Manager if the origin is wrong.
            </Note>
          ) : null}
          {product.slides ? <Note>This piece is on {product.slides} homepage slide(s). Their links move too, but check their wording does not name the earlier maker.</Note> : null}
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setReviewing(false)}>
              Back
            </Button>
            <Button variant="accent" pending={pending} pendingLabel="Saving…" onClick={confirm}>
              Confirm maker
            </Button>
          </div>
        </>
      ) : (
        <>
          <label className="type-label flex flex-col gap-2 font-medium">
            New maker
            <select value={chosen} onChange={(e) => setChosen(e.target.value)} className={cn(control, "font-normal")}>
              <option value="">Choose a maker</option>
              {makers
                .filter((m) => m.id !== product.maker?.id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.code} · {m.state}
                  </option>
                ))}
            </select>
          </label>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="accent" disabled={!chosen} onClick={() => setReviewing(true)}>
              Review change
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
