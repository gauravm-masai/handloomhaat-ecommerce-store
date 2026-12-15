import { DirectorySkeleton } from "@/components/weaver/DirectorySections";
import { getStrings } from "@/modules/content/strings";

export default async function Loading() {
  const s = await getStrings();
  return <DirectorySkeleton label={s.text("directory.loading")} />;
}
