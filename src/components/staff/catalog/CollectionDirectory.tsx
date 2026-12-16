"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { removeCollectionAction, saveCollectionAction } from "@/modules/catalog/staff/actions";
import type { CollectionRow, PickableProduct } from "@/modules/catalog/staff/taxonomy";
import { Dialog } from "../Dialog";
import { Alert, Note, PageHeading, Panel, td, textButton, th } from "../ui";
import { ProductPicker, useSave } from "./shared";

const count = (n: number) => `${n} ${n === 1 ? "product" : "products"}`;
const move = "flex size-11 items-center justify-center rounded-control hover:bg-sage disabled:opacity-40";

type Props = { rows: CollectionRow[]; products: PickableProduct[]; canManage: boolean };

export function CollectionDirectory({ rows, products, canManage }: Props) {
  // undefined: nothing open. null: a new collection.
  const [open, setOpen] = useState<CollectionRow | null | undefined>(undefined);
  const [notice, setNotice] = useState("");
  const done = (text: string) => {
    setNotice(text);
    setOpen(undefined);
  };

  return (
    <>
      <PageHeading
        title="Collections"
        action={
          canManage ? (
            <Button variant="accent" onClick={() => setOpen(null)}>
              ＋ Add collection
            </Button>
          ) : undefined
        }
      />
      <p role="status" className={notice ? "type-label mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
        {notice}
      </p>
      <Panel>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">There are no collections yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Collections</caption>
              <thead className="bg-sage">
                <tr>
                  <th scope="col" className={th}>Name</th>
                  <th scope="col" className={th}>Products</th>
                  <th scope="col" className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-parchment hover:bg-sage/40">
                    <td className={td}>{row.name}</td>
                    <td className={td}>{count(row.productIds.length)}</td>
                    <td className={`${td} text-right`}>
                      {canManage ? (
                        <button type="button" className={textButton} aria-label={`Manage ${row.name}`} onClick={() => setOpen(row)}>
                          Manage
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {open !== undefined ? <CollectionForm collection={open} products={products} onClose={() => setOpen(undefined)} onDone={done} /> : null}
    </>
  );
}

function CollectionForm({ collection, products, onClose, onDone }: { collection: CollectionRow | null; products: PickableProduct[]; onClose: () => void; onDone: (notice: string) => void }) {
  const [name, setName] = useState(collection?.name ?? "");
  const [chosen, setChosen] = useState<string[]>(collection?.productIds ?? []);
  const [removing, setRemoving] = useState(false);
  const { problem, pending, save } = useSave(onDone);
  const byId = new Map(products.map((p) => [p.id, p]));

  const shift = (index: number, by: number) => {
    const next = [...chosen];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setChosen(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save(() => saveCollectionAction(collection?.id ?? null, { name, productIds: chosen }), collection ? `Saved ${name}.` : `Created ${name}.`);
  };

  if (collection && removing) {
    return (
      <Dialog title={`Remove ${collection.name}`} onClose={onClose}>
        <Note>
          {collection.usedByOffer
            ? "An offer uses this collection, so it cannot be removed."
            : "The collection is removed from the store. Its products and their other collections stay as they are."}
        </Note>
        {problem ? <Alert>{problem}</Alert> : null}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => setRemoving(false)}>
            Back
          </Button>
          <Button variant="accent" disabled={collection.usedByOffer} pending={pending} pendingLabel="Removing…" onClick={() => save(() => removeCollectionAction(collection.id), `Removed ${collection.name}.`)}>
            Remove collection
          </Button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={collection ? "Manage collection" : "Add collection"} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Name" value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} />
        <ProductPicker legend="Included products" products={products} chosen={chosen} onChange={setChosen} />
        {chosen.length > 1 ? (
          <fieldset>
            <legend className="type-label font-semibold">Order in the collection</legend>
            <ol className="mt-2 max-h-56 overflow-y-auto rounded-control border border-parchment">
              {chosen.map((id, i) => (
                <li key={id} className="type-label flex items-center justify-between gap-2 px-3">
                  <span>
                    {i + 1}. {byId.get(id)?.name}
                  </span>
                  <span className="flex shrink-0">
                    <button type="button" className={move} disabled={i === 0} aria-label={`Move ${byId.get(id)?.name} up`} onClick={() => shift(i, -1)}>
                      <Icon name="up" />
                    </button>
                    <button type="button" className={move} disabled={i === chosen.length - 1} aria-label={`Move ${byId.get(id)?.name} down`} onClick={() => shift(i, 1)}>
                      <Icon name="chevron" />
                    </button>
                  </span>
                </li>
              ))}
            </ol>
          </fieldset>
        ) : null}
        <Note>Changes are live in the store as soon as you save.</Note>
        {problem ? <Alert>{problem}</Alert> : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {collection ? (
            <button type="button" className={textButton} onClick={() => setRemoving(true)}>
              Remove collection
            </button>
          ) : (
            <span />
          )}
          <Button type="submit" variant="accent" disabled={!name.trim()} pending={pending} pendingLabel="Saving…">
            {collection ? "Save" : "Create collection"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
