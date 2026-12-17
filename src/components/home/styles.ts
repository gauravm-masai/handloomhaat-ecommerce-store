/*
 * The homepage's type and spacing, taken from the approved homepage wireframe
 * (brand/wireframes/HandloomHaat.html). Colours are tokens only. Sizes that the
 * wireframe ties to the window width keep that rule through clamp().
 */

/** Section heading: 36px to 52px, following the window width. */
export const h2Size = "font-serif text-[clamp(2.25rem,3.1vw,3.25rem)] font-semibold leading-[1.08] tracking-[-0.035em]";
export const h2 = `${h2Size} text-peacock`;

/** Small heading inside a panel (25px). */
export const h3 = "font-serif text-[25px] font-semibold leading-[1.08] tracking-[-0.02em] text-peacock";

/** Section margins: 78px above and below, 5.3% of the page at each side. */
export const section = "mx-[5.3%] my-[4.875rem] scroll-mt-24";

/** The small caps label with a gold rule before it. */
export const labelBase =
  "mb-[17px] flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.19em] before:h-px before:w-9 before:bg-gold before:content-['']";
export const label = `${labelBase} text-madder`;

/** Solid action. */
export const btnBase =
  "inline-flex items-center justify-center gap-2.5 rounded-[3px] px-[23px] py-3.5 text-sm font-semibold no-underline transition-colors hover:bg-madder hover:text-ivory";
export const btn = `${btnBase} bg-peacock text-ivory`;

/** Underlined text action. */
export const line = "inline-block border-b border-current py-1 text-sm font-semibold text-peacock no-underline transition-colors hover:text-madder";

/** Heading row: heading, then tabs or a selector, then a link. */
export const bar = "mb-[26px] flex flex-wrap items-center justify-between gap-5";

/** Two equal halves on Sage, as used by the occasion, region, colour and maker panels. */
export const split = "grid overflow-hidden bg-sage lg:grid-cols-2";

/** The text half of a split: 9% padding, centred, with 20px around paragraphs. */
export const panel = "self-center p-6 lg:p-[9%] [&_p]:my-5 [&_p]:max-w-[54ch] [&_p]:text-tobacco";

/** The picture half of a split: 430px tall. */
export const splitPicture = "relative h-72 lg:h-[430px]";
