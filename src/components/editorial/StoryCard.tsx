import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import type { StoryCard as Story } from "@/modules/editorial/queries";

/** One link per story: a picture, its kind and place, the title and the lead. */
export function StoryCard({ story, kind, read }: { story: Story; kind: string; read: string }) {
  return (
    <Link href={story.href} className="group flex flex-col gap-3 text-ink no-underline">
      <div className="relative aspect-[3/2] overflow-hidden rounded-panel bg-sage">
        {story.image ? <Image src={story.image.url} srcSet={story.image.srcSet} alt={story.image.alt} fill sizes="(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 100vw" className="object-cover" /> : null}
      </div>
      <p className="type-label font-semibold uppercase tracking-widest text-madder">{[kind, story.place].filter(Boolean).join(" · ")}</p>
      <h3 className="type-section text-peacock group-hover:underline group-hover:underline-offset-4">{story.title}</h3>
      <p className="type-body">{story.standfirst}</p>
      <span className="type-label font-semibold text-peacock">{read}</span>
    </Link>
  );
}
