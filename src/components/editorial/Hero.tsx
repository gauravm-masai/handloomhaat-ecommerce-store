import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Picture } from "@/modules/storefront/picture";

/** A picture and words side by side, 53 and 47 on a desktop, stacked on a phone. With no picture the words take the full width. */
export function Hero({ image, tone = "parchment", children }: { image: Picture | null; tone?: "parchment" | "sage"; children: ReactNode }) {
  return (
    <div className={cn(tone === "sage" ? "bg-sage" : "bg-parchment")} data-surface={tone}>
      <div className={cn("mx-auto grid max-w-page", image && "lg:grid-cols-[53%_47%]")}>
        {image ? (
          <div className="relative aspect-[4/3] w-full lg:aspect-auto lg:min-h-[28rem]">
            <Image src={image.url} srcSet={image.srcSet} alt={image.alt} fill priority sizes="(min-width: 1024px) 53vw, 100vw" className="object-cover" />
          </div>
        ) : null}
        <div className="flex flex-col justify-center gap-3 px-4 py-8 sm:px-6 lg:px-12 lg:py-14">{children}</div>
      </div>
    </div>
  );
}

export const Eyebrow = ({ children }: { children: ReactNode }) => <p className="type-label font-semibold uppercase tracking-widest text-madder">{children}</p>;
