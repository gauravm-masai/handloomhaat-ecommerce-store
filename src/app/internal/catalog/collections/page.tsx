import { CollectionDirectory } from "@/components/staff/catalog/CollectionDirectory";
import { listCollections } from "@/modules/catalog/staff/taxonomy";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function CatalogCollectionsPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("catalog.collection.view")) {
    return <p className="type-body">Your role does not allow this page. No changes were made.</p>;
  }
  return <CollectionDirectory {...await listCollections(actor.id)} canManage={actor.permissions.has("catalog.collection.manage")} />;
}
