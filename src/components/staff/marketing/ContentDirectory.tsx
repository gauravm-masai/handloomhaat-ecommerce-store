"use client";

import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { publishContentAction, saveDraftAction, withdrawContentAction } from "@/modules/marketing/actions";
import type { ContentItem, listContent } from "@/modules/marketing/content";
import { KINDS, PAGES, type ContentInput, type ContentKind } from "@/modules/marketing/content-rules";
import type { ActionNotice } from "./types";
import { Dialog } from "../Dialog";
import { Alert, Note, PageHeading, Panel, Pill, td, textButton, th } from "../ui";
import { Check, Select, Status, TextArea, useRun } from "./shared";

type Data = Awaited<ReturnType<typeof listContent>>;
type Piece = { productId: string; optional: boolean };

export function ContentDirectory(data: Data) {
  // undefined: nothing open. null: new content.
  const [open, setOpen] = useState<ContentItem | null | undefined>(undefined);
  const [notice, setNotice] = useState("");
  const [kind, setKind] = useState("");
  const done = (text: string) => {
    setNotice(text);
    setOpen(undefined);
  };
  const rows = data.items.filter((i) => !kind || i.kind === kind);

  return (
    <>
      <PageHeading
        title="Storefront content"
        action={
          <Button variant="accent" onClick={() => setOpen(null)}>
            ＋ Add content
          </Button>
        }
      />
      <Status notice={notice} />
      <div className="mb-4 max-w-xs">
        <Select label="Content type" options={[{ value: "", label: "All types" }, ...KINDS]} value={kind} onChange={(e) => setKind(e.target.value)} />
      </div>
      <Panel>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">There is no content of this type yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Storefront content</caption>
              <thead className="bg-sage">
                <tr>
                  <th scope="col" className={th}>Position</th>
                  <th scope="col" className={th}>Content</th>
                  <th scope="col" className={th}>Status</th>
                  <th scope="col" className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const shown = row.draft ?? row.live;
                  return (
                    <tr key={row.key} className="border-t border-parchment">
                      <td className={td}>{shown && "position" in shown ? shown.position : "By story"}</td>
                      <td className={td}>
                        <span className="block font-semibold">{row.title}</span>
                        <span className="block text-muted">{row.kindLabel}</span>
                      </td>
                      <td className={td}>
                        <Pill tone={row.status === "Withdrawn" || row.status === "Hidden" ? "off" : "plain"}>{row.status}</Pill>
                      </td>
                      <td className={`${td} text-right`}>
                        <button type="button" className={textButton} aria-label={`Edit ${row.title}`} onClick={() => setOpen(row)}>
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className="type-label mt-4 text-muted">FAQs and information pages are fixed. Maker stories are edited with the maker’s profile.</p>
      {open !== undefined ? <ContentForm item={open} data={data} onClose={() => setOpen(undefined)} onDone={done} /> : null}
    </>
  );
}

const BLANK: Record<string, string> = {
  kind: "banner", title: "", body: "", story: "INSPIRE", linkLabel: "", destination: "product", target: "", mediaId: "", pinned: "", campaignId: "",
  collectionId: "", standfirst: "", heading: "", bodyOne: "", bodyTwo: "", storyKind: "TECHNIQUE", productId: "", occasion: "", styling: "", position: "1",
};

const toForm = (input: ContentInput | null): Record<string, string> => ({
  ...BLANK,
  ...(input ? Object.fromEntries(Object.entries(input).filter(([k]) => k !== "pieces").map(([k, v]) => [k, v === null ? "" : v === true ? "yes" : v === false ? "" : String(v)])) : {}),
});

function toInput(f: Record<string, string>, pieces: Piece[]): unknown {
  return { ...f, pinned: f.pinned === "yes", campaignId: f.campaignId || null, position: Number(f.position), pieces };
}

const choose = (label: string, list: { id: string; name: string }[]) => [{ value: "", label }, ...list.map((x) => ({ value: x.id, label: x.name }))];

function ContentForm({ item, data, onClose, onDone }: { item: ContentItem | null; data: Data; onClose: () => void; onDone: ActionNotice }) {
  const start = item?.draft ?? item?.live ?? null;
  const [f, setForm] = useState(() => toForm(start));
  const [pieces, setPieces] = useState<Piece[]>(start?.kind === "lookbook" ? start.pieces : []);
  const [confirming, setConfirming] = useState(false);
  const { problem, pending, run } = useRun(onDone);
  const set = (key: string) => (e: { target: { value: string } }) => setForm({ ...f, [key]: e.target.value });
  const kind = f.kind as ContentKind;
  const key = item?.key ?? null;
  const token = item?.token ?? "";
  const art = data.artwork.find((a) => a.id === f.mediaId);
  const text = (name: string, label: string, max: number) => <Field label={label} value={f[name]} maxLength={max} onChange={set(name)} />;
  const area = (name: string, label: string, max: number) => <TextArea label={label} value={f[name]} maxLength={max} onChange={set(name)} />;
  const products = choose("Choose a product", data.products);

  const targets =
    f.destination === "product" ? data.products : f.destination === "maker" ? data.weavers : f.destination === "collection" ? data.collections : f.destination === "page" ? PAGES.map((p) => ({ id: p.value, name: p.label })) : [];

  return (
    <Dialog title={item ? "Edit content" : "Add content"} onClose={onClose}>
      {item ? null : <Select label="Content type" options={KINDS} value={kind} onChange={set("kind")} />}
      {text("title", kind === "banner" ? "Headline" : "Title", kind === "collection" ? 80 : 120)}
      {kind === "banner" ? (
        <>
          {area("body", "Text", 300)}
          <Select label="Story" options={[{ value: "INSPIRE", label: "Inspire" }, { value: "DISCOVER", label: "Discover" }, { value: "CONNECT", label: "Connect" }]} value={f.story} onChange={set("story")} />
          {text("linkLabel", "Button label", 40)}
          <Select
            label="Opens"
            options={[...(item?.live ? [{ value: "keep", label: "Current link" }] : []), { value: "product", label: "A product" }, { value: "collection", label: "A collection" }, { value: "maker", label: "A maker" }, { value: "page", label: "A page" }]}
            value={f.destination}
            onChange={(e) => setForm({ ...f, destination: e.target.value, target: "" })}
          />
          {f.destination === "keep" ? null : <Select label="Destination" options={choose("Choose a destination", targets)} value={f.target} onChange={set("target")} />}
          <Select
            label="Artwork"
            options={choose("Choose approved artwork", data.artwork.map((a) => ({ id: a.id, name: `${a.product ?? "Brand"} — ${a.alt}`.slice(0, 90) })))}
            value={f.mediaId}
            onChange={set("mediaId")}
          />
          {art ? <Image src={art.url} alt={art.alt} width={640} height={320} unoptimized className="h-48 w-full rounded-control object-cover" /> : null}
          <Check label="Always show this banner for its story" checked={f.pinned === "yes"} onChange={(on) => setForm({ ...f, pinned: on ? "yes" : "" })} />
        </>
      ) : null}
      {kind === "collection" ? (
        <>
          {area("body", "Text", 300)}
          <Select label="Collection" options={choose("Choose a collection", data.collections)} value={f.collectionId} onChange={set("collectionId")} />
        </>
      ) : null}
      {kind === "article" ? (
        <>
          {area("standfirst", "Lead paragraph", 300)}
          {text("heading", "Section heading", 120)}
          {area("bodyOne", "First paragraph", 3000)}
          {area("bodyTwo", "Second paragraph", 3000)}
          <Select label="Article kind" options={[{ value: "MAKER", label: "Maker" }, { value: "TECHNIQUE", label: "Technique" }, { value: "OCCASION", label: "Occasion" }]} value={f.storyKind} onChange={set("storyKind")} />
          <Select label="Product (supplies the pictures and shop link)" options={products} value={f.productId} onChange={set("productId")} />
        </>
      ) : null}
      {kind === "lookbook" ? (
        <>
          {text("occasion", "Occasion", 40)}
          {area("styling", "Styling note", 600)}
          <Pieces pieces={pieces} products={data.products} onChange={setPieces} />
        </>
      ) : null}
      {kind === "banner" ? null : <Field label="Position (1 shows first)" type="number" min={1} value={f.position} onChange={set("position")} />}
      <Select label="Campaign" options={[{ value: "", label: "Independent" }, ...data.campaigns.filter((c) => !c.paused || c.id === f.campaignId).map((c) => ({ value: c.id, label: c.paused ? `${c.name} (inactive)` : c.name }))]} value={f.campaignId} onChange={set("campaignId")} />

      <section aria-label="Preview" className="rounded-panel border border-parchment p-4">
        <p className="type-label text-muted">Preview · not public until published</p>
        <p className="type-section text-peacock">{f.title || "Untitled"}</p>
        <p className="type-body">{kind === "article" ? f.standfirst : kind === "lookbook" ? f.styling : f.body}</p>
      </section>
      {item?.status === "Live + draft" && item.live ? <Note>Public now: {item.live.title}</Note> : null}
      <Note>Saving a draft leaves the public page as it is. Publish changes it at once.</Note>
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {item?.live && item.status !== "Withdrawn" ? (
          confirming ? (
            <Button variant="secondary" pending={pending} onClick={() => run(() => withdrawContentAction(item.key, token), "Withdrawn. The record is kept.")}>
              Confirm withdraw
            </Button>
          ) : (
            <button type="button" className={textButton} onClick={() => setConfirming(true)}>
              Withdraw
            </button>
          )
        ) : (
          <span />
        )}
        <div className="flex gap-3">
          <Button variant="secondary" pending={pending} onClick={() => run(() => saveDraftAction(key, token, toInput(f, pieces)), "Draft saved.")}>
            Save draft
          </Button>
          <Button variant="accent" pending={pending} onClick={() => run(() => publishContentAction(key, token, toInput(f, pieces)), "Published.")}>
            Publish
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function Pieces({ pieces, products, onChange }: { pieces: Piece[]; products: { id: string; name: string }[]; onChange: (p: Piece[]) => void }) {
  const name = (id: string) => products.find((p) => p.id === id)?.name ?? "Unavailable product";
  const shift = (i: number, by: number) => {
    const next = [...pieces];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="type-label font-semibold">Products in the look, in order</legend>
      <ol>
        {pieces.map((piece, i) => (
          <li key={piece.productId} className="type-label flex flex-wrap items-center gap-3 border-b border-parchment">
            <span className="min-w-0 flex-1">
              {i + 1}. {name(piece.productId)}
            </span>
            <Check label="Optional" checked={piece.optional} onChange={(optional) => onChange(pieces.map((p, at) => (at === i ? { ...p, optional } : p)))} />
            <button type="button" className={textButton} disabled={i === 0} aria-label={`Move ${name(piece.productId)} up`} onClick={() => shift(i, -1)}>
              Up
            </button>
            <button type="button" className={textButton} aria-label={`Remove ${name(piece.productId)}`} onClick={() => onChange(pieces.filter((_, at) => at !== i))}>
              Remove
            </button>
          </li>
        ))}
      </ol>
      <Select
        label="Add a product"
        options={choose("Choose a product", products.filter((p) => !pieces.some((x) => x.productId === p.id)))}
        value=""
        onChange={(e) => e.target.value && onChange([...pieces, { productId: e.target.value, optional: true }])}
      />
    </fieldset>
  );
}
