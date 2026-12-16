import { notFound, redirect } from "next/navigation";
import { termHref } from "@/modules/content/links";
import { termsInUse } from "@/modules/content/nav";

/** A fabric's address opens the catalogue filtered to it. */
export default async function FabricPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const term = (await termsInUse("FABRIC")).find((t) => t.slug === slug);
  if (!term) notFound();
  redirect(termHref("FABRIC", term.name));
}
