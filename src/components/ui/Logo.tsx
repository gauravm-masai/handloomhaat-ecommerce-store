import Image from "next/image";
import Link from "next/link";

/*
 * Approved Heritage Monogram artwork, used at its intrinsic aspect ratio.
 * Never restyle, stretch or add shadows. See brand/HandloomHaat-Brand-Guide.md.
 */
const ART = {
  horizontal: { src: "/brand/handloomhaat-horizontal.png", width: 2172, height: 724 },
  stackedIvory: { src: "/brand/handloomhaat-stacked-ivory.png", width: 1219, height: 624 },
} as const;

/** Horizontal logo on Warm Ivory, linking home. The link's one accessible name is "HandloomHaat home". */
export function HeaderLogo() {
  const { src, width, height } = ART.horizontal;
  return (
    <Link href="/" aria-label="HandloomHaat home" className="inline-block shrink-0">
      <Image src={src} width={width} height={height} alt="" priority sizes="180px" className="h-10 w-auto sm:h-12" />
    </Link>
  );
}

/** Stacked logo reversed to Warm Ivory, for the Peacock footer. */
export function FooterLogo() {
  const { src, width, height } = ART.stackedIvory;
  return <Image src={src} width={width} height={height} alt="HandloomHaat" sizes="200px" className="h-auto w-44 sm:w-52" />;
}

/** Horizontal logo for the staff workspace, which does not link to the storefront. */
export function StaffLogo({ className = "h-auto w-52" }: { className?: string }) {
  const { src, width, height } = ART.horizontal;
  return <Image src={src} width={width} height={height} alt="HandloomHaat" priority sizes="210px" className={className} />;
}
