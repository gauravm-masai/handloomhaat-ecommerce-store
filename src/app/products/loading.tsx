import { ListingSkeleton } from "@/components/shop/ListingSkeleton";
import { getStrings } from "@/modules/content/strings";

export default async function Loading() {
  const s = await getStrings();
  return <ListingSkeleton label={s.text("listing.loading")} />;
}
