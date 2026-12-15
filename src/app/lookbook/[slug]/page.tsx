import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LookView } from "@/components/editorial/LookView";
import { getLook } from "@/modules/editorial/queries";

// Read on every request: a published, paused or expired look shows on the next load.
export const dynamic = "force-dynamic";

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const look = await getLook((await params).slug);
  return look ? { title: `${look.occasion}: ${look.title}`, description: look.styling } : {};
}

export default async function LookPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const look = await getLook((await params).slug);
  if (!look) notFound();
  return <LookView look={look} searchParams={await searchParams} />;
}
