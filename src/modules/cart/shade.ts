// Custom shades that are not in the palette: the colour picker's value, or the
// main colour of a reference photo. The photo is read in the browser and never sent.

/** A shade as the server stores it. */
export const isShade = (value: string) => /^#[0-9a-f]{6}$/.test(value);

/**
 * The most common colour among RGBA pixels, or null when there is none.
 * Similar pixels are counted together. A white studio background is passed over
 * unless the picture is nothing else.
 */
export function dominantShade(pixels: ArrayLike<number>): string | null {
  type Bucket = { count: number; r: number; g: number; b: number; white: boolean };
  const buckets = new Map<number, Bucket>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const [r, g, b, a] = [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
    if (a < 128) continue;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0, white: Math.min(r, g, b) >= 232 };
    buckets.set(key, { ...bucket, count: bucket.count + 1, r: bucket.r + r, g: bucket.g + g, b: bucket.b + b });
  }
  const all = [...buckets.values()];
  const coloured = all.filter((c) => !c.white);
  const top = (coloured.length ? coloured : all).sort((x, y) => y.count - x.count)[0];
  if (!top) return null;
  return `#${[top.r, top.g, top.b].map((sum) => Math.round(sum / top.count).toString(16).padStart(2, "0")).join("")}`;
}
