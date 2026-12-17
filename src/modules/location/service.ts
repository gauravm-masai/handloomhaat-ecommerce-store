import "server-only";
import { cleanCoords, parseReverse, type Place } from "./rules";

export type LocationResult = { kind: "found"; place: Place } | { kind: "outside" | "invalid" | "busy" | "unavailable" };

const ENDPOINT = "https://nominatim.openstreetmap.org/reverse";
const TIMEOUT_MS = 8_000;
// OpenStreetMap's free service asks for at most one request a second overall: each shopper waits a few seconds between tries.
const GAP_MS = 3_000;
const last = new Map<string, number>();

type Deps = { fetchJson?: (url: string) => Promise<unknown>; now?: number };

const fetchJson = async (url: string): Promise<unknown> => {
  const response = await fetch(url, {
    // A generic name, as the service asks, with nothing about the shopper or the project owner.
    headers: { "User-Agent": "HandloomHaat-demo-store/1.0", "Accept-Language": "en" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`lookup answered ${response.status}`);
  return response.json();
};

/**
 * City, state and PIN code for a place, from OpenStreetMap. Called only for a signed-in shopper, after the
 * browser has asked permission and the shopper has agreed. The coordinates are rounded, sent once, and
 * neither they nor the answer are saved or logged. The shopper edits the result in the form.
 */
export async function lookupLocation(customerId: string, raw: unknown, deps: Deps = {}): Promise<LocationResult> {
  const { lat, lon } = (raw ?? {}) as { lat?: unknown; lon?: unknown };
  const spot = cleanCoords(lat, lon);
  if (!spot) return { kind: "invalid" };
  const now = deps.now ?? Date.now();
  if (now - (last.get(customerId) ?? 0) < GAP_MS) return { kind: "busy" };
  last.set(customerId, now);
  if (last.size > 5_000) last.clear();
  try {
    const url = `${ENDPOINT}?format=jsonv2&addressdetails=1&zoom=18&lat=${spot.lat}&lon=${spot.lon}`;
    const place = parseReverse(await (deps.fetchJson ?? fetchJson)(url));
    return place ? { kind: "found", place } : { kind: "outside" };
  } catch {
    // The reason is not logged: it could carry the place.
    return { kind: "unavailable" };
  }
}
