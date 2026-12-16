import { notFound } from "next/navigation";
import { ProductEditor } from "@/components/staff/catalog/ProductEditor";
import { getEditorOptions, getProductForEdit } from "@/modules/catalog/staff/editor";
import { requireStaff } from "@/modules/staff-auth/session";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string; tab?: string }> };

/** One product, or "new". The list's filters come along, so Back returns to them. */
export default async function ProductEditorPage({ params, searchParams }: Props) {
  const actor = await requireStaff();
  if (!actor.permissions.has("catalog.view")) return null;
  const [{ id }, { from, tab }] = await Promise.all([params, searchParams]);
  const canEdit = actor.permissions.has("catalog.edit");
  const isNew = id === "new";
  if (isNew && !canEdit) return <p className="type-body">Your role does not allow this page. No changes were made.</p>;
  const [product, options] = await Promise.all([isNew ? null : getProductForEdit(actor.id, id), getEditorOptions(actor.id)]);
  if (!isNew && !product) notFound();
  // Only a catalogue list is a place to go back to.
  const backHref = /^\/internal\/catalog\/(products|variants)(\?|$)/.test(from ?? "") ? from! : "/internal/catalog/products";
  const can = { edit: canEdit, file: canEdit && actor.permissions.has("catalog.collection.manage"), price: canEdit && actor.permissions.has("catalog.price.change"), personalise: canEdit && actor.permissions.has("catalog.customisation.manage"), publish: actor.permissions.has("catalog.publish") };
  const showPrices = product ? product.showPrices : can.price;
  return <ProductEditor key={id} product={product} options={options} can={can} showPrices={showPrices} backHref={backHref} tab={tab} />;
}
