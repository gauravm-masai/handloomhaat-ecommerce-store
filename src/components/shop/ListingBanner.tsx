import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { Container } from "@/components/ui/Container";
import type { Picture } from "@/modules/storefront/catalogue";

/** The page's one h1 on a Parchment banner, with a photograph that fades in from the right. */
export function ListingBanner({ label, title, subtitle, image }: { label: string; title: string; subtitle: string; image: Picture | null }) {
  return (
    <div className="bg-parchment" data-surface="parchment">
      <Container className="relative isolate overflow-hidden py-8 lg:py-10">
        {image ? (
          <Image
            src={image.url}
            srcSet={image.srcSet}
            alt=""
            fill
            priority
            sizes="(min-width: 1024px) 46vw, 40vw"
            className="-z-10 !left-auto !w-2/5 object-cover object-[50%_42%] [mask-image:linear-gradient(90deg,transparent,black_46%)] lg:!w-[46%]"
          />
        ) : null}
        <p className="type-label font-semibold uppercase tracking-widest text-madder">{label}</p>
        <h1 className="type-page-title mt-2 max-w-[72%] text-peacock lg:max-w-[55%]">{title}</h1>
        <p className="type-body measure mt-2 hidden text-ink sm:block lg:max-w-[55%]">{subtitle}</p>
      </Container>
    </div>
  );
}
