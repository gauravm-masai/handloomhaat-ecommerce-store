import { CategoryDirectory } from "@/components/staff/catalog/CategoryDirectory";
import { listCategories } from "@/modules/catalog/staff/taxonomy";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function CatalogCategoriesPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("catalog.collection.view")) {
    return <p className="type-body">Your role does not allow this page. No changes were made.</p>;
  }
  return <CategoryDirectory {...await listCategories(actor.id)} canManage={actor.permissions.has("catalog.collection.manage")} />;
}
