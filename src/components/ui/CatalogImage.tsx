import Image, { type ImageProps } from "next/image";
import { cn } from "@/lib/cn";

type Props = ImageProps & {
  /** The stored sizes of a catalogue picture, as "url 320w, url 640w". */
  srcSet?: string;
};

/**
 * A catalogue picture. Catalogue pictures are already stored in every size
 * the page needs (as WebP), so the browser picks one from `srcSet` and it is
 * sent as is: no second round of compression by the image optimiser. A
 * picture with no `srcSet` (editorial artwork) still goes through next/image.
 */
export function CatalogImage({ srcSet, src, alt, fill, priority, sizes, loading, className, width, height, ...rest }: Props) {
  if (!srcSet || typeof src !== "string") {
    return <Image src={src} alt={alt} fill={fill} priority={priority} sizes={sizes} loading={loading} className={className} width={width} height={height} {...rest} />;
  }
  return (
    // A plain img on purpose: the sizes were made in advance, so Next must not re-encode them.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      width={fill ? undefined : width}
      height={fill ? undefined : height}
      loading={priority ? "eager" : (loading ?? "lazy")}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={cn(fill && "absolute inset-0 h-full w-full", className)}
    />
  );
}
