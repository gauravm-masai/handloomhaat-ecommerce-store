// Places a state's marker on the India outline (public/maps/india-outline.svg).
// The outline spans x 10 to 905 and y 10 to 1010 inside a 915 × 1020 box and
// covers longitude 68.1 to 97.4 and latitude 6.75 to 37.1, so a straight scale
// is close enough for a marker that only says "around here".

const BOX = { width: 915, height: 1020 };
const OUTLINE = { left: 10, right: 905, top: 10, bottom: 1010 };
const EXTENT = { west: 68.1, east: 97.4, north: 37.1, south: 6.75 };

/** Percent of the outline box's width and height, rounded to one decimal. */
export function markerPercent(lon: number, lat: number): { x: number; y: number } {
  const x = OUTLINE.left + ((lon - EXTENT.west) / (EXTENT.east - EXTENT.west)) * (OUTLINE.right - OUTLINE.left);
  const y = OUTLINE.top + ((EXTENT.north - lat) / (EXTENT.north - EXTENT.south)) * (OUTLINE.bottom - OUTLINE.top);
  const round = (n: number) => Math.round(n * 10) / 10;
  return { x: round((x / BOX.width) * 100), y: round((y / BOX.height) * 100) };
}
