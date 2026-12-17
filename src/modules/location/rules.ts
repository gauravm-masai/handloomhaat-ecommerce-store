// "Use my location": checking the coordinates and reading OpenStreetMap's answer.
// Pure, so it is tested alone.

import { STATES } from "@/modules/checkout/contracts";
import { isIndianPin } from "@/modules/pricing/quote";

export type Place = { city: string; state: string; pincode: string };

/** Roughly the box around India. Anything outside it is refused before any outside service is called. */
const BOX = { south: 6, north: 37.6, west: 68, east: 97.6 };

/**
 * Coordinates from the browser, rounded to four decimals (about 10 metres, enough for a PIN code and
 * no more precise than needed), or null when they are not numbers or are outside India.
 */
export function cleanCoords(lat: unknown, lon: unknown): { lat: number; lon: number } | null {
  if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < BOX.south || lat > BOX.north || lon < BOX.west || lon > BOX.east) return null;
  return { lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4 };
}

const ALIASES: Record<string, (typeof STATES)[number]> = {
  orissa: "Odisha",
  pondicherry: "Puducherry",
  uttaranchal: "Uttarakhand",
  "nct of delhi": "Delhi",
  "national capital territory of delhi": "Delhi",
  "jammu & kashmir": "Jammu and Kashmir",
  "andaman & nicobar islands": "Andaman and Nicobar Islands",
  "dadra and nagar haveli": "Dadra and Nagar Haveli and Daman and Diu",
  "daman and diu": "Dadra and Nagar Haveli and Daman and Diu",
};

/** One of the states the store ships to, or "" when the name is not one of them. */
export function matchState(name: unknown): string {
  if (typeof name !== "string") return "";
  const key = name.trim().toLowerCase();
  return STATES.find((s) => s.toLowerCase() === key) ?? ALIASES[key] ?? "";
}

const CITY_KEYS = ["city", "town", "village", "suburb", "city_district", "municipality", "county", "state_district"] as const;

/**
 * City, state and PIN code from an OpenStreetMap reverse-lookup reply. Only an address in India counts.
 * A part that is missing or not usable is left empty so the shopper types it. Null when there is nothing to fill.
 */
export function parseReverse(reply: unknown): Place | null {
  const address = (reply as { address?: Record<string, unknown> } | null)?.address;
  if (!address || typeof address !== "object" || String(address.country_code ?? "").toLowerCase() !== "in") return null;
  const raw = CITY_KEYS.map((k) => address[k]).find((v): v is string => typeof v === "string" && v.trim() !== "");
  const city = (raw ?? "").replace(/[^\p{L}\p{N} .'-]/gu, "").trim().slice(0, 60);
  const post = typeof address.postcode === "string" ? address.postcode.replace(/\s/g, "") : "";
  const pincode = isIndianPin(post) ? post : "";
  const state = matchState(address.state);
  return city || state || pincode ? { city, state, pincode } : null;
}
