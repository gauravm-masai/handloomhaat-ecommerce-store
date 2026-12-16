import { VariantDirectory } from "@/components/staff/catalog/VariantDirectory";
import { listVariants } from "@/modules/catalog/staff/variants";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function CatalogVariantsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireStaff();
  // The layout shows "access denied"; nothing is read here for anyone else.
  if (!actor.permissions.has("catalog.view")) return null;
  return <VariantDirectory data={await listVariants(actor.id, await searchParams)} canEdit={actor.permissions.has("catalog.edit")} />;
}
