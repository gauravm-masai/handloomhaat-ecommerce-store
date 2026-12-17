// The studio's offline colour preview: an approximation made in the browser from
// the catalogue photograph. It cannot tell a border from a face, so the page
// always says it is approximate. Nothing here is saved or sent anywhere.

/** Red, green, blue (0 to 255) of a "#rrggbb" shade, or null when it is not one. */
export function shadeRgb(shade: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(shade);
  return match ? [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)] : null;
}

/**
 * Recolour RGBA pixels toward a shade, keeping the light and dark of the weave.
 * The outer tenth at each side and the top fifth are left alone (background and
 * head), warm skin tones are mostly kept, and pale neutrals are tinted less.
 * Returns a new array; the input is not changed.
 */
export function tintPixels(source: ArrayLike<number>, width: number, height: number, shade: string): Uint8ClampedArray<ArrayBuffer> {
  const rgb = shadeRgb(shade);
  const out = new Uint8ClampedArray(source.length);
  out.set(source);
  if (!rgb) return out;
  for (let i = 0; i < out.length; i += 4) {
    const x = (i / 4 % width) / width;
    const y = Math.floor(i / 4 / width) / height;
    if (y < 0.23 || x < 0.1 || x > 0.9) continue;
    const [r, g, b] = [out[i], out[i + 1], out[i + 2]];
    const lum = r * 0.3 + g * 0.59 + b * 0.11;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    let weight = Math.min(1, (x - 0.1) * 8, (0.9 - x) * 8, (y - 0.23) * 14) * 0.86;
    if (r > g * 1.15 && g > b * 1.12 && y < 0.58) weight *= 0.08;
    if (sat < 25 && lum > 155) weight *= 0.4;
    for (let c = 0; c < 3; c++) out[i + c] = out[i + c] * (1 - weight) + weight * (rgb[c] * (0.45 + lum / 210) + Math.max(0, lum - 190) * 0.7);
  }
  return out;
}
