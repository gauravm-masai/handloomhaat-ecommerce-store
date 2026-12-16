import type { Metadata } from "next";
import { LinkIndex } from "@/components/shop/LinkIndex";
import { fabricLinks } from "@/modules/content/indexes";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getStrings()).text("index.fabrics.title") };
}

export default async function Page() {
  return <LinkIndex titleKey="index.fabrics.title" groups={await fabricLinks()} />;
}
