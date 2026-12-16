import type { Metadata } from "next";
import { LinkIndex } from "@/components/shop/LinkIndex";
import { collectionLinks } from "@/modules/content/indexes";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getStrings()).text("index.collections.title") };
}

export default async function Page() {
  return <LinkIndex titleKey="index.collections.title" groups={await collectionLinks()} />;
}
