import { ProductLinks } from "@/components/staff/artisans/ProductLinks";
import { listMakerChoices, listProductLinks } from "@/modules/artisans/links";
import { getStrings } from "@/modules/content/strings";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function ProductLinksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireStaff();
  // The layout shows "access denied" to others; nothing is read here without the permission.
  if (!actor.permissions.has("artisan.product.link")) return null;
  const [directory, makers, strings] = await Promise.all([listProductLinks(actor.id, await searchParams), listMakerChoices(actor.id), getStrings()]);
  // The staff screen uses the shopper's own passport labels.
  return <ProductLinks directory={directory} makers={makers} labels={strings.group("pdp.passport")} />;
}
