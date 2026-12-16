import { notFound } from "next/navigation";
import { ProductPreview } from "@/components/staff/catalog/ProductPreview";
import { getProductForEdit } from "@/modules/catalog/staff/editor";
import { lowestPrice } from "@/modules/catalog/staff/products";
import { requireStaff } from "@/modules/staff-auth/session";

/** Staff only, so a draft never has a public address. */
export default async function ProductPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("catalog.view")) return null;
  const { id } = await params;
  const product = await getProductForEdit(actor.id, id);
  if (!product) notFound();
  return <ProductPreview product={product} price={await lowestPrice(actor.id, id)} canEdit={actor.permissions.has("catalog.edit")} />;
}
