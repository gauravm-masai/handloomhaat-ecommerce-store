import { ProductDirectory } from "@/components/staff/catalog/ProductDirectory";
import { listProducts } from "@/modules/catalog/staff/products";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function CatalogProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireStaff();
  // The layout shows "access denied"; nothing is read here for anyone else.
  if (!actor.permissions.has("catalog.view")) return null;
  return <ProductDirectory data={await listProducts(actor.id, await searchParams)} canEdit={actor.permissions.has("catalog.edit")} />;
}
