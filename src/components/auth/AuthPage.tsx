import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import type { ReactNode } from "react";
import { Container } from "@/components/ui/Container";
import { getAuthEditorial } from "@/modules/storefront/authEditorial";
import { getStrings } from "@/modules/content/strings";

/**
 * The frame for sign in, create account and password recovery. When the Marketing & Loyalty
 * Manager has published an editorial placement, the picture fills the left half on wide
 * screens and a shallow strip above the form on narrow ones. With none, only the form shows.
 */
export async function AuthPage({ title, intro, notice, children }: { title: string; intro?: string; notice?: ReactNode; children: ReactNode }) {
  const [editorial, s] = await Promise.all([getAuthEditorial(), getStrings()]);

  const form = (
    <div className="mx-auto w-full max-w-[430px]">
      <h1 className="type-page-title text-peacock">{title}</h1>
      {notice}
      {intro ? <p className="type-body mt-3">{intro}</p> : null}
      <div className="mt-8">{children}</div>
    </div>
  );

  if (!editorial) return <Container className="py-12 sm:py-16">{form}</Container>;

  const label = [editorial.state, editorial.weave].filter(Boolean).join(s.text("auth.editorial.separator"));
  return (
    <div className="grid min-[821px]:min-h-[calc(100dvh-4.5rem)] min-[821px]:grid-cols-[49%_51%]">
      <figure className="relative isolate m-0 h-[clamp(120px,21vh,205px)] bg-peacock text-ivory min-[821px]:h-auto">
        <Image
          src={editorial.imageUrl}
          srcSet={editorial.imageSrcSet}
          alt={editorial.alt}
          fill
          priority
          sizes="(min-width: 821px) 49vw, 100vw"
          className="-z-20 object-cover object-[50%_37%] min-[821px]:object-[50%_29%]"
        />
        {/* Darkens the lower part so the caption is readable over any picture. */}
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-tobacco/90 to-transparent to-60%" />
        <figcaption className="absolute bottom-[11%] left-[7%] right-[6%] min-[821px]:bottom-[6%] min-[821px]:left-[9%]">
          {label ? <p className="type-label mb-2 hidden uppercase tracking-wide min-[821px]:block">{label}</p> : null}
          <p className="type-section text-ivory max-[820px]:text-xl">{editorial.name}</p>
          {editorial.weaver ? (
            <p className="type-body mt-1">
              <Link href={editorial.weaver.href} className="text-ivory underline underline-offset-4">
                {s.text("auth.editorial.woven", { name: editorial.weaver.name })}
              </Link>
            </p>
          ) : null}
        </figcaption>
      </figure>
      <div className="px-4 py-10 sm:px-6 min-[821px]:flex min-[821px]:items-center min-[821px]:py-16">{form}</div>
    </div>
  );
}
