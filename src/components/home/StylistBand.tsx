import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { btnBase, h2Size, labelBase, section } from "./styles";
import type { Picture } from "@/modules/storefront/catalogue";

type Copy = { label: string; heading: string; body: string; cta: { label: string; href: string } };

/** The dark Peacock band that opens the same stylist as the header. */
export function StylistBand({ image, copy }: { image: Picture | null; copy: Copy }) {
  return (
    <section aria-labelledby="home-stylist" data-surface="peacock" className={cn(section, "grid overflow-hidden bg-peacock text-ivory lg:grid-cols-2")}>
      <div className="self-center p-6 lg:p-[9%]">
        <p className={cn(labelBase, "text-parchment")}>{copy.label}</p>
        <h2 id="home-stylist" className={cn(h2Size, "text-ivory")}>
          {copy.heading}
        </h2>
        <p className="my-5 max-w-[54ch] text-[15px] text-parchment">{copy.body}</p>
        <Link href={copy.cta.href} className={cn(btnBase, "bg-ivory text-peacock")}>
          <Icon name="sparkle" width={20} height={20} />
          {copy.cta.label}
        </Link>
      </div>
      {image ? (
        <div className="relative h-72 lg:h-[430px]">
          <Image src={image.url} srcSet={image.srcSet} alt={image.alt} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover object-[50%_25%]" />
        </div>
      ) : null}
    </section>
  );
}
