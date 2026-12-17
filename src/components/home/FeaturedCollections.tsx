import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { CampaignTrack } from "@/components/shop/CampaignTrack";
import type { FeaturedCollection } from "@/modules/storefront/featured";

/** Counts views and clicks only for a collection that belongs to a running campaign. */
function Tracked({
  campaignId,
  children,
}: {
  campaignId: string | null;
  children: React.ReactNode;
}) {
  return campaignId ? (
    <CampaignTrack campaignId={campaignId} className="h-full">
      {children}
    </CampaignTrack>
  ) : (
    <>{children}</>
  );
}

/** The collections Marketing is featuring. Renders nothing when there are none. */
export function FeaturedCollections({
  collections,
}: {
  collections: FeaturedCollection[];
}) {
  if (collections.length === 0) return null;
  return (
    <ul className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:px-8 md:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]">
      {collections.map((c) => (
        <li key={c.id}>
          <Tracked campaignId={c.campaignId}>
            <Link
              href={c.href}
              className="flex h-full flex-col overflow-hidden rounded-panel border border-parchment bg-ivory no-underline"
            >
              {c.image ? (
                <span className="relative block aspect-[4/3]">
                  <Image
                    src={c.image.url}
                    srcSet={c.image.srcSet}
                    alt={c.image.alt}
                    fill
                    sizes="(min-width: 768px) 50vw, 100vw"
                    className="object-cover"
                  />
                </span>
              ) : null}
              <span className="flex flex-col gap-2 p-6">
                <span className="type-section text-peacock">{c.title}</span>
                <span className="type-body text-muted">{c.body}</span>
              </span>
            </Link>
          </Tracked>
        </li>
      ))}
    </ul>
  );
}
