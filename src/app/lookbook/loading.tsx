import { CardsSkeleton } from "@/components/editorial/States";
import { getStrings } from "@/modules/content/strings";

export default async function Loading() {
  const s = await getStrings();
  return <CardsSkeleton label={s.text("lookbook.loading")} />;
}
