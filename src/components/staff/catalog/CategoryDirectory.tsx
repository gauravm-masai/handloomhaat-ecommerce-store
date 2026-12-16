"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { removeCategoryAction, saveCategoryAction } from "@/modules/catalog/staff/actions";
import type { CategoryRow, PickableProduct } from "@/modules/catalog/staff/taxonomy";
import { Dialog } from "../Dialog";
import { Alert, control, Note, PageHeading, Panel, td, textButton, th } from "../ui";
import { ProductPicker, useSave } from "./shared";

const count = (n: number) => `${n} ${n === 1 ? "product" : "products"}`;

type Props = { rows: CategoryRow[]; products: PickableProduct[]; canManage: boolean };

export function CategoryDirectory({ rows, products, canManage }: Props) {
  // undefined: nothing open. null: a new category.
  const [open, setOpen] = useState<CategoryRow | null | undefined>(undefined);
  const [notice, setNotice] = useState("");
  const done = (text: string) => {
    setNotice(text);
    setOpen(undefined);
  };

  return (
    <>
      <PageHeading
        title="Categories"
        action={
          canManage ? (
            <Button variant="accent" onClick={() => setOpen(null)}>
              ＋ Add category
            </Button>
          ) : undefined
        }
      />
      <p role="status" className={notice ? "type-label mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
        {notice}
      </p>
      <Panel>
        {rows.length === 0 ? (
          <p className="type-body p-10 text-center">There are no categories yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <caption className="sr-only">Categories</caption>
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
                    <td className={td}>{row.label}</td>
                    <td className={td}>{count(row.totalProducts)}</td>
                    <td className={`${td} text-right`}>
                      {canManage ? (
                        <button type="button" className={textButton} aria-label={`Manage ${row.label}`} onClick={() => setOpen(row)}>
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
      {open !== undefined ? <CategoryForm category={open} rows={rows} products={products} onClose={() => setOpen(undefined)} onDone={done} /> : null}
    </>
  );
}

function CategoryForm({ category, rows, products, onClose, onDone }: { category: CategoryRow | null; rows: CategoryRow[]; products: PickableProduct[]; onClose: () => void; onDone: (notice: string) => void }) {
  const [name, setName] = useState(category?.name ?? "");
  const [parentId, setParentId] = useState(category?.parentId ?? "");
  const [chosen, setChosen] = useState<string[]>([]);
  const [removing, setRemoving] = useState(false);
  const [moveTo, setMoveTo] = useState("");
  const { problem, pending, save } = useSave(onDone);

  const path = (id: string | null) => rows.find((r) => r.id === id)?.label ?? "No category";
  // Itself and everything under it: their paths start with its own.
  const inside = (row: CategoryRow) => Boolean(category) && (row.id === category!.id || row.label.startsWith(`${category!.label} › `));
  const elsewhere = rows.filter((r) => !inside(r));
  // A new category goes live at once, so only published products can start it.
  const movable = products.filter((p) => (category ? p.categoryId !== category.id : p.published));
  const inUse = Boolean(category) && (category!.totalProducts > 0 || rows.some((r) => r.parentId === category!.id));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save(() => saveCategoryAction(category?.id ?? null, { name, parentId: parentId || null, productIds: chosen }), category ? `Saved ${name}.` : `Created ${name}.`);
  };

  if (category && removing) {
    return (
      <Dialog title={`Remove ${category.name}`} onClose={onClose}>
        {inUse ? (
          <label className="type-label flex flex-col gap-1 font-semibold">
            Move its products and subcategories to
            <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className={control}>
              <option value="">Choose a category</option>
              {elsewhere.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <Note>This category is empty. Removing it cannot be undone.</Note>
        )}
        {problem ? <Alert>{problem}</Alert> : null}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => setRemoving(false)}>
            Back
          </Button>
          <Button variant="accent" disabled={inUse && !moveTo} pending={pending} pendingLabel="Removing…" onClick={() => save(() => removeCategoryAction(category.id, moveTo || null), `Removed ${category.name}.`)}>
            Remove category
          </Button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={category ? "Manage category" : "Add category"} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Name" value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} />
        <label className="type-label flex flex-col gap-1 font-semibold">
          Parent category
          <select value={parentId} onChange={(e) => setParentId(e.target.value)} className={control}>
            <option value="">Top level</option>
            {elsewhere.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <ProductPicker
          legend={category ? "Move products into this category" : "Products to start it with"}
          products={movable}
          chosen={chosen}
          onChange={setChosen}
          hint={(p) => `now in ${path(p.categoryId)}`}
        />
        <Note>
          {category ? "Changes are live in the store as soon as you save." : "Choose at least one product. The category is live in the store as soon as you create it."} A product is in one category, so a chosen
          product leaves its current one.
        </Note>
        {problem ? <Alert>{problem}</Alert> : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {category ? (
            <button type="button" className={textButton} onClick={() => setRemoving(true)}>
              Remove category
            </button>
          ) : (
            <span />
          )}
          <Button type="submit" variant="accent" disabled={!name.trim() || (!category && chosen.length === 0)} pending={pending} pendingLabel="Saving…">
            {category ? "Save" : "Create category"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
