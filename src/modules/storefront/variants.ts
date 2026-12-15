// Choosing a variant (colour and size) on a product page. Pure, so the server
// and the browser use the same rules.

export type PickableVariant = { id: string; sku: string; colour: string; size: string; pricePaise: number };

export const colourOf = <V extends PickableVariant>(variants: V[]) => [...new Set(variants.map((v) => v.colour).filter(Boolean))];

/** The sizes offered in a colour, in the order the catalogue lists them. */
export const sizesOf = <V extends PickableVariant>(variants: V[], colour: string) =>
  variants.filter((v) => v.colour === colour && v.size).map((v) => v.size);

/** The one variant for a colour and size, or undefined when that pair is not sold. */
export function findVariant<V extends PickableVariant>(variants: V[], colour: string, size: string): V | undefined {
  return variants.find((v) => v.colour === colour && v.size === size);
}

/**
 * Where the page opens: the variant named in the address if it exists, else
 * the first colour. A size is chosen only if the shopper already chose it
 * (through the address); a required size is never picked for them.
 */
export function initialChoice<V extends PickableVariant>(variants: V[], sku: string | null): { colour: string; size: string } {
  const named = sku ? variants.find((v) => v.sku === sku) : undefined;
  if (named) return { colour: named.colour, size: named.size };
  return { colour: variants[0]?.colour ?? "", size: "" };
}

/** The variant a price is quoted for: the chosen one, or the cheapest in the colour while a size is still to be chosen. */
export function quotedVariant<V extends PickableVariant>(variants: V[], colour: string, size: string): V {
  const exact = findVariant(variants, colour, size);
  if (exact) return exact;
  const inColour = variants.filter((v) => v.colour === colour);
  const pool = inColour.length > 0 ? inColour : variants;
  return pool.reduce((low, v) => (v.pricePaise < low.pricePaise ? v : low), pool[0]);
}
